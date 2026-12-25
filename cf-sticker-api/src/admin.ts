export const ADMIN_HTML = String.raw`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>表情管理台</title>
<style>
:root{--bg:#0f1115;--panel:#181b22;--panel2:#20242d;--line:#2d3340;--text:#e8ecf4;--muted:#919bb0;--accent:#ffb648;--accent2:#ff7a59;--danger:#ff5d6c;--ok:#4fd18b}
*{box-sizing:border-box}html,body{margin:0;padding:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif}
button,input,select,textarea{font-family:inherit;font-size:14px}
button{cursor:pointer}
.hidden{display:none!important}
.login-shell{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px}
.login-card{width:min(420px,100%);background:var(--panel);border:1px solid var(--line);border-radius:20px;padding:32px;box-shadow:0 24px 80px rgba(0,0,0,.35)}
.login-card h1{font-size:24px;margin:0 0 8px}
.login-card p{color:var(--muted);margin:0 0 24px;line-height:1.7;font-size:13px}
.field{display:flex;flex-direction:column;gap:7px;margin-bottom:16px}
.field label{color:var(--muted);font-size:12px}
.input,select,textarea{background:#11141a;color:var(--text);border:1px solid var(--line);border-radius:10px;padding:11px 12px;outline:none;width:100%}
.input:focus,select:focus,textarea:focus{border-color:var(--accent)}
textarea{min-height:90px;resize:vertical}
.btn{border:0;border-radius:10px;padding:10px 15px;background:var(--panel2);color:var(--text);font-weight:600}
a.btn{text-decoration:none;display:inline-flex;align-items:center}
.btn:hover{filter:brightness(1.15)}
.btn.primary{background:linear-gradient(135deg,var(--accent),var(--accent2));color:#1c1407}
.btn.danger{color:var(--danger);border:1px solid rgba(255,93,108,.35);background:rgba(255,93,108,.08)}
.btn.small{padding:7px 10px;font-size:12px;border-radius:8px}
.error{color:var(--danger);min-height:20px;font-size:13px;margin-top:8px}
.app-head{position:sticky;top:0;z-index:5;background:rgba(15,17,21,.92);backdrop-filter:blur(14px);border-bottom:1px solid var(--line)}
.head-inner{max-width:1400px;margin:0 auto;padding:16px 22px;display:flex;align-items:center;gap:18px;flex-wrap:wrap}
.brand{font-size:20px;font-weight:800;letter-spacing:.5px}
.brand span{color:var(--accent)}
.stat{color:var(--muted);font-size:13px}
.stat b{color:var(--text);font-size:16px;margin-left:4px}
.head-actions{margin-left:auto;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.search-wrap{display:flex;gap:8px;flex:1;min-width:240px;max-width:480px}
.search-wrap .input{padding:9px 12px}
main{max-width:1400px;margin:0 auto;padding:22px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:16px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:16px;overflow:hidden;display:flex;flex-direction:column;min-height:340px;position:relative}
.select-box{position:absolute;right:10px;top:10px;z-index:2;width:20px;height:20px;accent-color:var(--accent);cursor:pointer;background:#11141a}
.card.selected{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.thumb{height:190px;background:radial-gradient(circle at 50% 30%,#2b303b,#151820);display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden}
.thumb img,.thumb video{max-width:100%;max-height:100%;object-fit:contain}
.thumb .type{position:absolute;left:10px;top:10px;background:rgba(0,0,0,.55);color:#fff;font-size:11px;padding:4px 7px;border-radius:999px}
.card-body{padding:13px 14px 14px;display:flex;flex-direction:column;gap:10px;flex:1}
.scores{display:flex;flex-wrap:wrap;gap:5px}
.score{font-size:11px;padding:4px 6px;border-radius:6px;background:var(--panel2);color:var(--muted)}
.score b{color:var(--accent);font-weight:700;margin-left:3px}
.meta{font-size:12px;color:var(--muted);line-height:1.55;word-break:break-word}
.notes{font-size:13px;line-height:1.55;color:var(--text);background:#11141a;border-radius:8px;padding:8px;min-height:38px;max-height:80px;overflow:auto;white-space:pre-wrap}
.card-foot{display:flex;gap:8px;align-items:center;margin-top:auto}
.card-foot .id{font-size:10px;color:#5f6b80;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
.empty{padding:80px 20px;text-align:center;color:var(--muted)}
.pager{display:flex;justify-content:center;align-items:center;gap:12px;margin:24px 0}
.modal{position:fixed;inset:0;z-index:20;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:20px}
.modal-card{background:var(--panel);border:1px solid var(--line);border-radius:18px;width:min(720px,100%);max-height:92vh;overflow:auto;padding:22px}
.modal-card h2{margin:0 0 18px;font-size:19px}
.row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.score-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px}
.score-field{background:#11141a;border:1px solid var(--line);border-radius:10px;padding:9px}
.score-field label{display:block;color:var(--muted);font-size:11px;margin-bottom:5px}
.score-field select{border:0;padding:0;background:transparent;font-weight:700;color:var(--accent)}
.modal-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:18px}
.toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);background:#20242d;border:1px solid var(--line);padding:11px 16px;border-radius:10px;z-index:50;font-size:13px;box-shadow:0 12px 40px rgba(0,0,0,.4)}
.toast.bad{border-color:rgba(255,93,108,.5);color:#ffb3ba}
@media(max-width:600px){.head-inner{padding:12px 14px}main{padding:14px}.row{grid-template-columns:1fr}.score-grid{grid-template-columns:repeat(2,1fr)}}
</style>
</head>
<body>
<div id="login" class="login-shell">
  <div class="login-card">
    <h1>表情管理台</h1>
    <p>管理已入库表情的评分、备注与 Telegram 元数据，支持上传和删除。</p>
    <div class="field"><label>管理口令</label><input id="tokenInput" class="input" type="password" placeholder="输入 ADMIN_TOKEN" autocomplete="current-password"></div>
    <button id="loginBtn" class="btn primary" style="width:100%">进入管理台</button>
    <div id="loginError" class="error"></div>
  </div>
</div>

<div id="app" class="hidden">
  <header class="app-head">
    <div class="head-inner">
      <div class="brand" id="brandTitle">表情<span>管理台</span></div>
      <div class="stat">共 <b id="totalCount">0</b> 条</div>
      <div class="search-wrap">
        <input id="searchInput" class="input" placeholder="搜索备注、emoji、贴纸集、ID…" enterkeyhint="search">
        <button id="searchBtn" class="btn">搜索</button>
      </div>
      <div class="head-actions">
        <a id="pageSwitchLink" class="btn" href="/admin/disabled">已停用表情</a>
        <button id="refreshBtn" class="btn">刷新</button>
        <button id="reanalyzeBtn" class="btn" disabled>重新分析情绪</button>
        <button id="uploadBtn" class="btn primary">上传新表情</button>
        <button id="logoutBtn" class="btn small">退出</button>
      </div>
    </div>
  </header>
  <main>
    <div id="grid" class="grid"></div>
    <div id="pager" class="pager hidden">
      <button id="prevBtn" class="btn small">上一页</button>
      <span id="pageInfo" class="stat"></span>
      <button id="nextBtn" class="btn small">下一页</button>
    </div>
  </main>
</div>

<div id="editModal" class="modal hidden">
  <div class="modal-card">
    <h2>编辑表情</h2>
    <div class="score-grid" id="editScores"></div>
    <div class="row">
      <div class="field"><label>立场 stance</label><select id="editStance"><option value="sincere">sincere</option><option value="ironic">ironic</option><option value="uncertain">uncertain</option></select></div>
      <div class="field"><label>歧义 ambiguous</label><select id="editAmbiguous"><option value="false">否</option><option value="true">是</option></select></div>
    </div>
    <div class="field"><label>备注 notes</label><textarea id="editNotes" placeholder="复合情绪、歧义或缺失信息"></textarea></div>
    <div class="field"><label>证据 evidence（每行一条）</label><textarea id="editEvidence" placeholder="每行一条证据"></textarea></div>
    <div class="row">
      <div class="field"><label>Telegram emoji</label><input id="editEmoji" class="input"></div>
      <div class="field"><label>贴纸集名称</label><input id="editSetName" class="input"></div>
    </div>
    <div class="modal-actions"><button id="editCancel" class="btn">取消</button><button id="editSave" class="btn primary">保存修改</button></div>
  </div>
</div>

<div id="uploadModal" class="modal hidden">
  <div class="modal-card">
    <h2>上传新表情</h2>
    <div class="field"><label>图片/贴纸文件（JPEG / PNG / WebP / GIF / WebM，≤5MiB）</label><input id="uploadFile" class="input" type="file" accept="image/*,video/webm"></div>
    <div class="field"><label>动图评分帧（GIF / 动画 WebP / WebM 需 2–5 张按时间排序的 JPEG）</label><input id="uploadFrames" class="input" type="file" accept="image/jpeg" multiple></div>
    <div class="row">
      <div class="field"><label>Telegram file_id（可选）</label><input id="uploadFileId" class="input"></div>
      <div class="field"><label>Telegram file_unique_id（可选）</label><input id="uploadUniqueId" class="input"></div>
    </div>
    <div class="row">
      <div class="field"><label>贴纸集名称（可选）</label><input id="uploadSetName" class="input"></div>
      <div class="field"><label>emoji（可选）</label><input id="uploadEmoji" class="input"></div>
    </div>
    <div id="uploadStatus" class="error"></div>
    <div class="modal-actions"><button id="uploadCancel" class="btn">取消</button><button id="uploadSubmit" class="btn primary">上传并评分</button></div>
  </div>
</div>

<script>
(function(){
  var DIMS=[['joy','喜悦'],['sadness','悲伤'],['anger','愤怒'],['fear','恐惧'],['disgust','厌恶'],['surprise','惊讶']];
  var LEVELS=[0,25,50,75,100];
  var PAGE_MODE='active';
  var state={token:sessionStorage.getItem('sticker_admin_token')||'',offset:0,limit:24,q:'',total:0,items:[],editing:null,blobs:[],selected:{},busy:false};
  var $=function(id){return document.getElementById(id)};
  function api(path,opts){
    opts=opts||{};
    var headers=opts.headers||{};
    headers['x-admin-token']=state.token;
    opts.headers=headers;
    return fetch(path,opts).then(function(r){
      if(r.status===401){throw new Error('AUTH');}
      if(!r.ok){return r.text().then(function(t){throw new Error(t||('HTTP '+r.status));});}
      return r;
    });
  }
  function toast(msg,bad){
    var old=document.querySelector('.toast'); if(old) old.remove();
    var d=document.createElement('div'); d.className='toast'+(bad?' bad':''); d.textContent=msg; document.body.appendChild(d);
    setTimeout(function(){d.remove();},2600);
  }
  function clearBlobs(){state.blobs.forEach(function(u){URL.revokeObjectURL(u);}); state.blobs=[];}
  function fmtTime(s){if(!s)return ''; var d=new Date(s); if(isNaN(d))return s; return d.toLocaleString('zh-CN',{hour12:false});}
  function showLogin(){ $('login').classList.remove('hidden'); $('app').classList.add('hidden'); }
  function showApp(){ $('login').classList.add('hidden'); $('app').classList.remove('hidden'); }
  function login(){
    var t=$('tokenInput').value.trim(); if(!t){$('loginError').textContent='请输入管理口令'; return;}
    state.token=t; $('loginError').textContent='验证中…';
    api('/api/admin/stickers?limit=1').then(function(r){return r.json();}).then(function(){
      sessionStorage.setItem('sticker_admin_token',t); $('loginError').textContent=''; showApp(); load();
    }).catch(function(){state.token=''; $('loginError').textContent='口令不正确或管理员口令未配置';});
  }
  function load(opts){
    opts=opts||{};
    var hadItems=state.items.length>0;
    var preserve=hadItems&&!opts.top;
    var scrollY=window.scrollY;
    var oldSelected=state.selected;
    if(!hadItems){ $('grid').innerHTML='<div class="empty" style="grid-column:1/-1">加载中…</div>'; }
    var oldBlobs=state.blobs; state.blobs=[];
    var url='/api/admin/stickers?limit='+state.limit+'&offset='+state.offset+'&q='+encodeURIComponent(state.q)+'&status='+(PAGE_MODE==='disabled'?'disabled':'active');
    api(url).then(function(r){return r.json();}).then(function(d){
      if(state.offset>0 && (!d.items||!d.items.length)){
        if(oldBlobs.length){oldBlobs.forEach(function(u){URL.revokeObjectURL(u);});}
        state.offset=Math.max(0,state.offset-state.limit); state.items=[]; load({top:true}); return;
      }
      state.items=d.items||[]; state.total=d.total||0; $('totalCount').textContent=state.total;
      var newSelected={};
      if(!opts.resetSelection){ state.items.forEach(function(it){ if(oldSelected[it.id]) newSelected[it.id]=true; }); }
      state.selected=newSelected; updateSelectionUI();
      render();
      if(oldBlobs.length){oldBlobs.forEach(function(u){URL.revokeObjectURL(u);});}
      if(preserve){ requestAnimationFrame(function(){window.scrollTo(0,scrollY);}); }
      else if(opts.top){ window.scrollTo(0,0); }
    }).catch(function(e){
      state.blobs=oldBlobs;
      if(e.message==='AUTH'){showLogin();}
      else if(!hadItems){ $('grid').innerHTML='<div class="empty" style="grid-column:1/-1">加载失败：'+e.message+'</div>'; }
      else { toast('加载失败：'+e.message,true); }
    });
  }
  function render(){
    var grid=$('grid'); grid.innerHTML='';
    if(!state.items.length){grid.innerHTML='<div class="empty" style="grid-column:1/-1">'+(PAGE_MODE==='disabled'?'没有已停用的表情。':'还没有表情，点右上角“上传新表情”添加。')+'</div>'; $('pager').classList.add('hidden'); return;}
    state.items.forEach(function(item){grid.appendChild(renderCard(item));});
    var pages=Math.max(1,Math.ceil(state.total/state.limit)); var page=Math.floor(state.offset/state.limit)+1;
    $('pager').classList.remove('hidden'); $('pageInfo').textContent=page+' / '+pages;
    $('prevBtn').disabled=page<=1; $('nextBtn').disabled=page>=pages;
  }
  function scoreSummary(scores){
    var arr=[];
    DIMS.forEach(function(x){var v=Number(scores[x[0]]||0); if(v>0) arr.push(x[1]+' '+v);});
    return arr.length?arr:['无情绪'];
  }
  function renderCard(item){
    var card=document.createElement('div'); card.className='card'+(state.selected[item.id]?' selected':'');
    var check=document.createElement('input'); check.type='checkbox'; check.className='select-box'; check.title='选择'; check.checked=!!state.selected[item.id];
    check.onchange=function(){
      if(check.checked) state.selected[item.id]=true; else delete state.selected[item.id];
      card.classList.toggle('selected',check.checked); updateSelectionUI();
    };
    card.appendChild(check);
    var thumb=document.createElement('div'); thumb.className='thumb';
    var type=document.createElement('div'); type.className='type'; type.textContent=String(item.content_type||'').replace('image/','').replace('video/','').toUpperCase();
    thumb.appendChild(type);
    var box=document.createElement('div'); box.style.width='100%'; box.style.height='100%'; box.style.display='flex'; box.style.alignItems='center'; box.style.justifyContent='center'; thumb.appendChild(box);
    api('/api/admin/images/'+item.id).then(function(r){return r.blob();}).then(function(blob){
      var u=URL.createObjectURL(blob); state.blobs.push(u);
      var el;
      if(item.content_type==='video/webm'){ el=document.createElement('video'); el.src=u; el.muted=true; el.loop=true; el.autoplay=true; el.playsInline=true; }
      else { el=document.createElement('img'); el.src=u; el.alt='sticker'; }
      el.style.maxWidth='100%'; el.style.maxHeight='100%'; box.appendChild(el);
    }).catch(function(){});
    card.appendChild(thumb);
    var body=document.createElement('div'); body.className='card-body';
    var scores=document.createElement('div'); scores.className='scores';
    scoreSummary(item.scores||{}).forEach(function(s){var c=document.createElement('span'); c.className='score'; c.textContent=s; scores.appendChild(c);});
    body.appendChild(scores);
    var meta=document.createElement('div'); meta.className='meta';
    var parts=[]; if(item.tg_emoji) parts.push(item.tg_emoji); if(item.tg_sticker_set_name) parts.push(item.tg_sticker_set_name); parts.push(fmtTime(item.created_at));
    meta.textContent=parts.join(' · '); body.appendChild(meta);
    var notes=document.createElement('div'); notes.className='notes'; notes.textContent=item.notes||'（无备注）'; body.appendChild(notes);
    var foot=document.createElement('div'); foot.className='card-foot';
    var id=document.createElement('span'); id.className='id'; id.textContent=item.id; foot.appendChild(id);
    var toggle=document.createElement('button'); toggle.className='btn small'; toggle.textContent=item.disabled?'启用':'停用'; toggle.onclick=function(){toggleDisabled(item);}; foot.appendChild(toggle);
    var edit=document.createElement('button'); edit.className='btn small'; edit.textContent='编辑'; edit.onclick=function(){openEdit(item);}; foot.appendChild(edit);
    var del=document.createElement('button'); del.className='btn small danger'; del.textContent='删除'; del.onclick=function(){removeItem(item);}; foot.appendChild(del);
    body.appendChild(foot); card.appendChild(body); return card;
  }
  function openEdit(item){
    state.editing=item;
    var wrap=$('editScores'); wrap.innerHTML='';
    DIMS.forEach(function(x){
      var f=document.createElement('div'); f.className='score-field';
      var l=document.createElement('label'); l.textContent=x[1]+' '+x[0]; f.appendChild(l);
      var s=document.createElement('select');
      LEVELS.forEach(function(v){var o=document.createElement('option'); o.value=String(v); o.textContent=String(v); if(Number((item.scores||{})[x[0]]||0)===v) o.selected=true; s.appendChild(o);});
      s.id='editScore_'+x[0]; f.appendChild(s); wrap.appendChild(f);
    });
    $('editStance').value=item.stance||'sincere';
    $('editAmbiguous').value=item.ambiguous?'true':'false';
    $('editNotes').value=item.notes||'';
    $('editEvidence').value=(item.evidence||[]).join('\n');
    $('editEmoji').value=item.tg_emoji||'';
    $('editSetName').value=item.tg_sticker_set_name||'';
    $('editModal').classList.remove('hidden');
  }
  function closeEdit(){ $('editModal').classList.add('hidden'); state.editing=null; }
  function saveEdit(){
    if(!state.editing) return;
    var scores={}; DIMS.forEach(function(x){scores[x[0]]=Number($('editScore_'+x[0]).value);});
    var body={scores:scores,stance:$('editStance').value,ambiguous:$('editAmbiguous').value==='true',notes:$('editNotes').value.trim()||null,evidence:$('editEvidence').value.split('\n').map(function(s){return s.trim();}).filter(Boolean),tg_emoji:$('editEmoji').value.trim()||null,tg_sticker_set_name:$('editSetName').value.trim()||null};
    api('/api/admin/stickers/'+state.editing.id,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json();}).then(function(){
      toast('已保存'); closeEdit(); load();
    }).catch(function(e){toast('保存失败：'+e.message,true);});
  }
  function removeItem(item){
    if(!window.confirm('确定删除这条表情？对应的 R2 文件也会删除，无法恢复。')) return;
    api('/api/admin/stickers/'+item.id,{method:'DELETE'}).then(function(r){return r.json();}).then(function(){toast('已删除'); load();}).catch(function(e){toast('删除失败：'+e.message,true);});
  }
  function toggleDisabled(item){
    var next=!item.disabled;
    api('/api/admin/stickers/'+item.id,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({disabled:next})}).then(function(r){return r.json();}).then(function(){
      toast(next?'已停用，搜索不再返回该表情':'已启用'); load();
    }).catch(function(e){toast((next?'停用':'启用')+'失败：'+e.message,true);});
  }
  function selectedIds(){ return Object.keys(state.selected); }
  function updateSelectionUI(){
    var n=selectedIds().length;
    var b=$('reanalyzeBtn');
    b.disabled=n===0||state.busy;
    if(!state.busy) b.textContent=n?('重新分析情绪 ('+n+')'):'重新分析情绪';
  }
  function blobToDataURL(blob){
    return new Promise(function(resolve,reject){
      var fr=new FileReader();
      fr.onload=function(){resolve(fr.result);};
      fr.onerror=function(){reject(new Error('读取图片失败'));};
      fr.readAsDataURL(blob);
    });
  }
  function loadAdminBlob(id){ return api('/api/admin/images/'+id).then(function(r){return r.blob();}); }
  function canvasJpeg(canvas){
    return new Promise(function(resolve,reject){
      canvas.toBlob(function(b){
        if(!b){reject(new Error('canvas export failed'));return;}
        blobToDataURL(b).then(resolve,reject);
      },'image/jpeg',0.86);
    });
  }
  async function extractWebmFrames(blob){
    var url=URL.createObjectURL(blob);
    try{
      var video=document.createElement('video');
      video.muted=true; video.playsInline=true; video.preload='auto'; video.src=url;
      await new Promise(function(resolve,reject){
        var done=false;
        video.onloadedmetadata=function(){ if(!done){done=true;resolve();} };
        video.onerror=function(){ if(!done){done=true;reject(new Error('WebM 解码失败'));} };
        setTimeout(function(){ if(!done){done=true;reject(new Error('WebM 加载超时'));} },8000);
      });
      var dur=video.duration;
      if(!isFinite(dur)||dur<=0) dur=0.3;
      var maxSide=Math.max(video.videoWidth||1,video.videoHeight||1);
      var scale=Math.min(1,512/maxSide);
      var canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round((video.videoWidth||1)*scale));
      canvas.height=Math.max(1,Math.round((video.videoHeight||1)*scale));
      var ctx=canvas.getContext('2d');
      var frames=[];
      for(var i=0;i<5;i++){
        var t=(dur-0.02)*i/4;
        if(t<0) t=0;
        await new Promise(function(resolve){
          var done=false;
          video.addEventListener('seeked',function(){ if(done)return; done=true; resolve(); },{once:true});
          video.currentTime=t;
          setTimeout(function(){ if(!done){done=true;resolve();} },1500);
        });
        ctx.drawImage(video,0,0,canvas.width,canvas.height);
        frames.push({type:'image/jpeg',data:await canvasJpeg(canvas)});
      }
      return frames;
    } finally { URL.revokeObjectURL(url); }
  }
  async function extractDecoderFrames(blob,mime){
    if(!('ImageDecoder' in window)) return null;
    var decoder;
    try{
      var data=await blob.arrayBuffer();
      decoder=new ImageDecoder({data:data,type:mime});
      await decoder.tracks.ready;
      var track=decoder.tracks.selectedTrack;
      var count=track&&track.frameCount?track.frameCount:1;
      if(!count||count<=1){ try{decoder.close();}catch(e){} return null; }
      var frames=[];
      var n=Math.min(5,count);
      for(var i=0;i<n;i++){
        var idx=Math.min(count-1,Math.round(i*(count-1)/(n-1)));
        var result=await decoder.decode({frameIndex:idx});
        var image=result.image;
        var maxSide=Math.max(image.displayWidth,image.displayHeight);
        var scale=Math.min(1,512/maxSide);
        var canvas=document.createElement('canvas');
        canvas.width=Math.max(1,Math.round(image.displayWidth*scale));
        canvas.height=Math.max(1,Math.round(image.displayHeight*scale));
        canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
        if(image.close) image.close();
        frames.push({type:'image/jpeg',data:await canvasJpeg(canvas)});
      }
      try{decoder.close();}catch(e){}
      return frames;
    }catch(e){
      try{ if(decoder) decoder.close(); }catch(_){}
      return null;
    }
  }
  async function framesForItem(item){
    if(item.content_type==='video/webm'){
      var vb=await loadAdminBlob(item.id);
      return await extractWebmFrames(vb);
    }
    if(item.content_type==='image/gif'||item.content_type==='image/webp'){
      var ib=await loadAdminBlob(item.id);
      return await extractDecoderFrames(ib,item.content_type);
    }
    return null;
  }
  async function reanalyzeSelected(){
    if(state.busy) return;
    var ids=selectedIds();
    if(!ids.length) return;
    state.busy=true; updateSelectionUI();
    var byId={};
    state.items.forEach(function(it){byId[it.id]=it;});
    var chunks=[];
    for(var i=0;i<ids.length;i+=8) chunks.push(ids.slice(i,i+8));
    try{
      for(var c=0;c<chunks.length;c++){
        var chunk=chunks[c];
        $('reanalyzeBtn').textContent='分析中 '+(c+1)+'/'+chunks.length+'…';
        var frames={};
        for(var j=0;j<chunk.length;j++){
          var item=byId[chunk[j]];
          if(!item) continue;
          var f=await framesForItem(item);
          if(f&&f.length) frames[item.id]=f;
        }
        var r=await api('/api/admin/reanalyze',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({ids:chunk,frames:frames})});
        await r.json();
      }
      toast('已重新分析 '+ids.length+' 张表情');
      load();
    }catch(e){
      if(e.message==='AUTH') showLogin();
      else toast('重新分析失败：'+e.message,true);
    }finally{
      state.busy=false; updateSelectionUI();
    }
  }
  function openUpload(){ $('uploadStatus').textContent=''; $('uploadFile').value=''; $('uploadFrames').value=''; $('uploadModal').classList.remove('hidden'); }
  function closeUpload(){ $('uploadModal').classList.add('hidden'); }
  function inferType(file){
    if(file.type) return file.type.toLowerCase();
    var n=file.name.toLowerCase();
    if(n.endsWith('.webp'))return 'image/webp'; if(n.endsWith('.webm'))return 'video/webm'; if(n.endsWith('.gif'))return 'image/gif'; if(n.endsWith('.png'))return 'image/png'; if(n.endsWith('.jpg')||n.endsWith('.jpeg'))return 'image/jpeg'; return '';
  }
  function submitUpload(){
    var f=$('uploadFile').files[0]; if(!f){$('uploadStatus').textContent='请选择文件'; return;}
    var fd=new FormData(); var t=inferType(f); fd.append('image',new File([f],f.name,{type:t}),f.name);
    Array.prototype.forEach.call($('uploadFrames').files,function(fr){fd.append('frame',new File([fr],fr.name,{type:'image/jpeg'}),fr.name);});
    [['uploadFileId','tg_file_id'],['uploadUniqueId','tg_file_unique_id'],['uploadSetName','tg_sticker_set_name'],['uploadEmoji','tg_emoji']].forEach(function(pair){var v=$(pair[0]).value.trim(); if(v) fd.append(pair[1],v);});
    $('uploadStatus').textContent='上传并评分中，请稍候…';
    fetch('/api/admin/upload',{method:'POST',headers:{'x-admin-token':state.token},body:fd}).then(function(r){
      return r.text().then(function(txt){ if(!r.ok) throw new Error(txt||('HTTP '+r.status)); return JSON.parse(txt); });
    }).then(function(d){
      $('uploadStatus').textContent=''; toast(d.duplicate?'已存在相同表情（重复）':'上传成功，已评分'); closeUpload(); load();
    }).catch(function(e){$('uploadStatus').textContent='上传失败：'+e.message;});
  }
  $('loginBtn').onclick=login; $('tokenInput').onkeydown=function(e){if(e.key==='Enter') login();};
  if(PAGE_MODE==='disabled'){
    document.title='已停用表情';
    $('brandTitle').innerHTML='已停用<span>表情</span>';
    $('pageSwitchLink').textContent='返回管理台';
    $('pageSwitchLink').href='/admin';
    $('uploadBtn').classList.add('hidden');
  }
  $('refreshBtn').onclick=function(){load();};
  $('reanalyzeBtn').onclick=reanalyzeSelected;
  $('logoutBtn').onclick=function(){sessionStorage.removeItem('sticker_admin_token'); state.token=''; showLogin();};
  $('searchBtn').onclick=function(){state.q=$('searchInput').value.trim(); state.offset=0; load({top:true,resetSelection:true});};
  $('searchInput').onkeydown=function(e){if(e.key==='Enter'){state.q=$('searchInput').value.trim(); state.offset=0; load({top:true,resetSelection:true});}};
  $('prevBtn').onclick=function(){if(state.offset>=state.limit){state.offset-=state.limit; load({top:true});}};
  $('nextBtn').onclick=function(){if(state.offset+state.limit<state.total){state.offset+=state.limit; load({top:true});}};
  $('editCancel').onclick=closeEdit; $('editSave').onclick=saveEdit;
  $('uploadBtn').onclick=openUpload; $('uploadCancel').onclick=closeUpload; $('uploadSubmit').onclick=submitUpload;
  if(state.token){ showApp(); load(); } else { showLogin(); }
})();
</script>
</body>
</html>`;

export const ADMIN_DISABLED_HTML = ADMIN_HTML.replace("var PAGE_MODE='active';", "var PAGE_MODE='disabled';");
