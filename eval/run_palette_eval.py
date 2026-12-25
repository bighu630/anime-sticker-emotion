#!/usr/bin/env python3
"""Score a labeled JSONL batch independently with the configured kkai VLM."""
import base64, hashlib, io, json, os, re, subprocess, sys, time, urllib.error, urllib.request
from datetime import datetime, timezone
from pathlib import Path
from PIL import Image, ImageOps

ROOT=Path(__file__).resolve().parents[1]
LABELS=Path(os.environ.get('LABELS_JSONL', str(ROOT/'data/labels/labels.jsonl')))
OUT=ROOT/'eval/results/palette-v1-kkai-gpt-20261213.jsonl'
PROMPT=(ROOT/'prompts/palette-v1.md').read_text()
DIMENSIONS=['joy','sadness','anger','fear','disgust','surprise']

def load_env():
 p=Path.home()/'.hermes/.env'
 if p.exists():
  for line in p.read_text().splitlines():
   if '=' in line and not line.lstrip().startswith('#'):
    k,v=line.split('=',1); os.environ.setdefault(k.strip(),v.strip().strip('"').strip("'"))


def image_data(path):
 raw_path=path
 if path.suffix.lower()=='.webm':
  proc=subprocess.run(['ffmpeg','-v','error','-i',str(path),'-frames:v','1','-f','image2pipe','-vcodec','png','-'],capture_output=True,timeout=60)
  if proc.returncode or not proc.stdout: raise RuntimeError('ffmpeg first-frame extraction failed: '+proc.stderr.decode('utf-8','replace')[:400])
  im=Image.open(io.BytesIO(proc.stdout))
 else:
  im=Image.open(path)
 with im:
  im=ImageOps.exif_transpose(im)
  im.thumbnail((768,768),Image.Resampling.LANCZOS)
  buf=io.BytesIO(); im.convert('RGB').save(buf,format='JPEG',quality=85,optimize=True)
  b=buf.getvalue()
 return b,hashlib.sha256(b).hexdigest()

def parse_answer(text):
 m=re.search(r'\{.*\}',text,re.S)
 if not m: raise ValueError('No JSON object in model response')
 obj=json.loads(m.group())
 scores=obj['scores']
 if set(scores)!=set(DIMENSIONS): raise ValueError('score dimensions mismatch')
 for d in DIMENSIONS:
  n=scores[d]
  if isinstance(n,bool) or not isinstance(n,int) or n not in (0,25,50,75,100): raise ValueError(f'invalid {d} score: {n!r}')
 if obj['has_emotion'] != any(scores[d] for d in DIMENSIONS): raise ValueError('has_emotion/scores contract mismatch')
 return obj

def call_model(model, data):
 endpoint='https://api.kkai.win/v1/chat/completions'
 body={'model':model,'temperature':0,'messages':[{'role':'user','content':[{'type':'text','text':PROMPT},{'type':'image_url','image_url':{'url':'data:image/jpeg;base64,'+base64.b64encode(data).decode('ascii')}}]}]}
 req=urllib.request.Request(endpoint,data=json.dumps(body).encode(),headers={'Authorization':'Bearer '+os.environ['KKAI_GPT_API_KEY'],'Content-Type':'application/json'},method='POST')
 with urllib.request.urlopen(req,timeout=180) as res: raw=res.read().decode('utf-8')
 response=json.loads(raw)
 text=response['choices'][0]['message']['content']
 if isinstance(text,list): text=''.join(x.get('text','') for x in text if isinstance(x,dict))
 return text,response

def main():
 load_env()
 if not os.environ.get('KKAI_GPT_API_KEY'): raise SystemExit('KKAI_GPT_API_KEY unavailable')
 model='gpt-6.2-sol'
 if len(sys.argv)>1: model=sys.argv[1]
 labels=[json.loads(x) for x in LABELS.read_text().splitlines() if x.strip()]
 existing={}
 if OUT.exists():
  for line in OUT.read_text().splitlines():
   try:
    r=json.loads(line); existing[r['image_id']]=r
   except Exception: pass
 with OUT.open('a') as f:
  for i,label in enumerate(labels,1):
   if label['image_id'] in existing and existing[label['image_id']].get('status')=='ok':
    print(f"{i}/{len(labels)} cached image_id={label['image_id']}",flush=True); continue
   path=ROOT/label['path']; start=time.monotonic()
   rec={'image_id':label['image_id'],'source_path':label['path'],'source_sha256':label['sha256'],'annotator':label.get('annotator'),'prompt_version':label.get('prompt_version'),'schema_version':label.get('schema_version'),'model':model,'endpoint':'https://api.kkai.win/v1/chat/completions','scored_at':datetime.now(timezone.utc).isoformat(),'normalization':{'max_edge_px':768,'format':'JPEG','quality':85,'exif_transpose':True},'human':{'scores':label['scores'],'has_emotion':label['has_emotion'],'stance':label['stance'],'ambiguous':label['ambiguous'],'skipped':label['skipped']}}
   try:
    data,norm_hash=image_data(path); rec['normalized_sha256']=norm_hash
    text,response=call_model(model,data)
    observed=json.loads(re.search(r'\{.*\}',text,re.S).group())
    rec.update(raw_response_text=text,provider_response=response)
    rec['raw_has_emotion']=observed['has_emotion']
    inferred=any(observed['scores'].values())
    rec['has_emotion_derived']=observed['has_emotion'] != inferred
    rec['vlm']=parse_answer(json.dumps({**observed,'has_emotion':inferred}))
    rec.update(status='ok',latency_seconds=round(time.monotonic()-start,3))
   except Exception as e:
    rec.update(status='error',latency_seconds=round(time.monotonic()-start,3),error=f'{type(e).__name__}: {e}')
   f.write(json.dumps(rec,ensure_ascii=False)+'\n'); f.flush(); os.fsync(f.fileno())
   print(f"{i}/{len(labels)} image_id={label['image_id']} status={rec['status']}",flush=True)
 print(f'OUTPUT={OUT}')

if __name__=='__main__': main()
