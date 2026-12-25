# Cloudflare sticker emotion API

The Worker uses D1 for searchable metadata and Telegram sticker identifiers, and R2 for original media bytes. Upload waits for KKAI VLM scoring before committing either record; exact SHA-256 duplicates are returned without another model call. `/api/nearest` ranks six-dimensional score vectors by raw Euclidean distance and returns protected URLs for the original media.

## Endpoints

所有接口都要求 `Authorization: Bearer <API_TOKEN>` 认证，响应使用 UTF-8。

生产 base URL：`https://sticker-emotion-api.bighunb666.workers.dev`。请由服务管理员通过私密渠道向接入方提供 API token；不要把 token 写入代码仓库、客户端应用或公共群聊。

### `POST /api/upload`

Multipart form fields:

- Required `image`: JPEG, PNG, WebP, GIF, or Telegram `.webm` sticker; original file is preserved byte-for-byte in R2. Max 5 MiB.
- Optional `frame`: append 2–5 JPEG parts in chronological order for GIF, animated WebP, and WebM. Each frame is max 1 MiB. Frames are scoring inputs only; original animation is stored and returned unchanged. The Worker intentionally rejects animated uploads without multiple frames rather than silently scoring the first frame.
- Optional `tg_file_id`, `tg_file_unique_id`, `tg_sticker_set_name`, `tg_emoji`.

Returns AI scores, evidence, stance, ambiguity, Telegram fields, and the stable record ID. Telegram `file_id` is usable by the bot to fetch the Telegram file; `file_unique_id` is the stable deduplication/reference identifier. Never use either as a public URL.

Example (static image):

```sh
curl -X POST "$BASE_URL/api/upload" \
  -H "Authorization: Bearer $API_TOKEN" \
  -F "image=@sticker.webp;type=image/webp" \
  -F "tg_file_id=$TG_FILE_ID" \
  -F "tg_file_unique_id=$TG_FILE_UNIQUE_ID" \
  -F "tg_emoji=🙂"
```

Example (animated sticker, frames produced by a client-side decoder such as ffmpeg):

```sh
curl -X POST "$BASE_URL/api/upload" \
  -H "Authorization: Bearer $API_TOKEN" \
  -F "image=@sticker.webm;type=video/webm" \
  -F "frame=@frame-01.jpg;type=image/jpeg" \
  -F "frame=@frame-02.jpg;type=image/jpeg" \
  -F "tg_file_id=$TG_FILE_ID" \
  -F "tg_file_unique_id=$TG_FILE_UNIQUE_ID"
```

On success, HTTP 201 returns `id`, `sha256`, `scores`, `hasEmotion`, `stance`, `ambiguous`, `evidence`, `frame_count`, and Telegram identifiers. A duplicate SHA-256 returns HTTP 200 with `duplicate: true`; it does not call the model again and does not update Telegram metadata.

### `POST /api/nearest`

JSON body:

```json
{"scores":{"joy":75,"sadness":0,"anger":0,"fear":0,"disgust":0,"surprise":50},"n":10,"exclude_ids":[]}
```

Scores must use 0/25/50/75/100. The `n` maximum is 10. Results include `image_url` (API URL serving the original bytes), scores, distance, and Telegram IDs. The URL requires the same bearer token. The distance is raw Euclidean distance on six independent intensity axes; it is not a probability or normalized mixture. This avoids large JSON/base64 responses and preserves animated media.

Example:

```sh
curl -X POST "$BASE_URL/api/nearest" \
  -H "Authorization: Bearer $API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"scores":{"joy":75,"sadness":0,"anger":0,"fear":0,"disgust":0,"surprise":50},"n":5}'
```

Each result has `image_url: "/api/images/<id>"`. Fetch the returned original media using the same token, for example `curl -H "Authorization: Bearer $API_TOKEN" "$BASE_URL/api/images/<id>" -o sticker.bin`. That image endpoint also supports `HEAD`.

Errors use `{ "error": "..." }` with HTTP 400 for invalid input, 401 for missing/invalid token, 413 for size limits, 415 for unsupported or mismatched media, 502 for AI scoring failure (nothing is stored), and 500 for internal errors. Animated uploads without 2–5 valid JPEG frames return 400.

## Admin console

管理页面：`https://sticker-emotion-api.bighunb666.workers.dev/admin`（已停用表情管理页：`/admin/disabled`）

使用独立 `ADMIN_TOKEN` 登录（通过 `wrangler secret put ADMIN_TOKEN` 设置，不要写入仓库）。当前部署实例的管理口令保存在 node3 的 `/root/tgbot/sticker-admin-token.txt`（权限 600）。

管理接口使用 `x-admin-token` 请求头，均受保护：

- `GET /api/admin/stickers?q=&limit=&offset=&status=active|disabled|all`：分页列出/搜索表情，默认只返回启用中的表情。
- `GET /api/admin/stickers/{id}`：读取单条表情。
- `PATCH /api/admin/stickers/{id}`：更新六维评分、stance、ambiguous、disabled、notes、evidence、Telegram emoji/贴纸集名称；`disabled=true` 后 `/api/nearest` 和公开图片接口不再返回该表情。
- `DELETE /api/admin/stickers/{id}`：删除 D1 记录及对应 R2 媒体。
- `POST /api/admin/upload`：上传新表情并调用 AI 评分（multipart 约同 `/api/upload`）。
- `POST /api/admin/reanalyze`：批量重新分析已入库表情。JSON body `{ "ids": [...], "frames": { "<id>": [{ "type": "image/jpeg", "data": "data:image/jpeg;base64,..." }] } }`；每批最多 10 张，多个表情图片在同一个 AI 请求中共享一份评分提示词，返回同顺序 JSON 数组；WebM 必须由客户端提供 2–5 张抽帧，GIF/动画 WebP 可选提供抽帧。
- `GET /api/admin/images/{id}`：读取受保护的原图/动图（管理台用 fetch + blob 显示）。

管理页支持列表搜索、分页浏览、缩略图预览、编辑评分/备注/证据/Telegram 信息、上传新表情、停用/启用、删除表情；操作后保持当前滚动位置和选择状态。动图上传时需提供 2–5 张按时间排序的 JPEG 帧。

## Local development

Use Node.js 22.18+ and npm. In this directory:

1. `npm install`
2. `npm run db:local`
3. `npx wrangler r2 bucket create sticker-emotion-images --local` (only if the local runtime reports the local bucket is not initialized)
4. Create `.dev.vars` (ignored) containing `API_TOKEN=<long-random-local-token>` and `KKAI_GPT_API_KEY=<existing-key>`.
5. `npm run dev`

Check `wrangler.jsonc` and the exact package versions before deployment. The checked-in D1 ID points to the current deployment; for your own environment, provision a D1 database and R2 bucket, update the database ID, then apply the migration remotely before deploying. Set production secrets with `npx wrangler secret put API_TOKEN` and `npx wrangler secret put KKAI_GPT_API_KEY`; don't put keys in `vars` or commit `.dev.vars`.

Before production, place the service behind Cloudflare Access or issue a separate strong API token to authorized bot/services. Restrict CORS to known callers when browser access is needed. Do not expose `tg_file_id` as an unauthenticated endpoint.
