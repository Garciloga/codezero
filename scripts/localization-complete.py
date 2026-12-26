"""Complete missing authored ES strings offline using the repository's Argos pipeline.

Input: JSON array produced from localization-audit (problems + warnings).
Dependencies: ctranslate2, sentencepiece, argostranslate and sacremoses.
Models: official Argos es_en/en_pt/en_fr 1.9 packages, unpacked below --models.
No network calls, credentials, live records or user content are read by this script.
"""
import argparse,html,json,re
from pathlib import Path
import ctranslate2
from argostranslate.tokenizer import BPETokenizer,SentencePieceTokenizer
parser=argparse.ArgumentParser();parser.add_argument('--sources',required=True);parser.add_argument('--models',required=True);parser.add_argument('--cache',required=True);parser.add_argument('--reviewed-english',action='store_true');args=parser.parse_args()
root=Path('lib/localization');cache_root=Path(args.cache);cache_root.mkdir(parents=True,exist_ok=True)
sources=json.loads(Path(args.sources).read_text())
# Preserve variable placeholders (numeric or named), regex/code, endpoints, paths and identifiers.
protected=re.compile(r'(`[^`]*`|https?://[^\s]+|\{[A-Za-z_0-9]+\}|(?:/[A-Za-z_][A-Za-z0-9_?=./-]*)|\b[A-Z][A-Z0-9_]{1,}\b|\b\d+(?:[.,:/–-]\d+)*\b|\b(?:Garciloga|CodeZero|Faro|Stripe|Supabase|Vercel|Resend|WebP|JavaScript|TypeScript|Python|Customer Success|Starter|Enterprise|Pro)\b)')
plans={};segments=[]
for source in sources:
 if source=='[A-ZÑ&a-zñ]{3,4}[0-9]{6}[A-Za-z0-9]{3}' or not re.search('[A-Za-zÀ-ÿ]',source):
  plans[source]=[('raw',source)];continue
 parts=[]
 for bit in protected.split(source):
  if not bit:continue
  if protected.fullmatch(bit) or not re.search('[A-Za-zÀ-ÿ]',bit):parts.append(('raw',bit));continue
  lead=bit[:len(bit)-len(bit.lstrip())];trail=bit[len(bit.rstrip()):]
  # Pipes delimit scenario choices, never merge or translate those separators.
  chunks=re.split(r'(\||\n|(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚ¿¡]))',bit.strip())
  for n,chunk in enumerate(chunks):
   if not chunk:continue
   if chunk.isspace() or chunk in ['|','\n']:parts.append(('raw',chunk));continue
   if n==0 and lead:parts.append(('raw',lead))
   parts.append(('segment',chunk));segments.append(chunk)
  if trail:parts.append(('raw',trail))
 plans[source]=parts
segments=list(dict.fromkeys(segments))
def run(src,dst,inputs):
 cachefile=cache_root/f'{src}-{dst}.json';cache=json.loads(cachefile.read_text()) if cachefile.exists() else {}
 remaining=[x for x in inputs if x not in cache];p=Path(args.models)/f'translate-{src}_{dst}-1_9'
 tok=BPETokenizer(p/'bpe.model',src,dst) if (p/'bpe.model').exists() else SentencePieceTokenizer(p/'sentencepiece.model')
 model=ctranslate2.Translator(str(p/'model'),device='cpu',compute_type='int8',inter_threads=1,intra_threads=4)
 for i in range(0,len(remaining),32):
  batch=remaining[i:i+32]
  translated=model.translate_batch([tok.encode(s) for s in batch],beam_size=3,max_batch_size=2048,batch_type='tokens',max_decoding_length=256,replace_unknowns=True)
  for source,out in zip(batch,translated):
   value=tok.decode(out.hypotheses[0]).strip()
   if not value:raise ValueError(f'Empty translation: {src}/{dst}: {source}')
   cache[source]=value
  cachefile.write_text(json.dumps(cache,ensure_ascii=False));print(src,dst,min(i+len(batch),len(remaining)),len(remaining),flush=True)
 return cache
# The reviewed English layer is also the pivot used by the established repository pipeline.
overrides_path=root/'complete-editorial-overrides.json'
overrides=json.loads(overrides_path.read_text()) if overrides_path.exists() else {}
if args.reviewed_english:
 english=json.loads((root/'en-complete.json').read_text())
else:
 en=run('es','en',segments)
 english={s:''.join(piece if kind=='raw' else en[piece] for kind,piece in parts) for s,parts in plans.items()}
english.update(overrides.get('en',{}))
(root/'en-complete.json').write_text(json.dumps(english,ensure_ascii=False,indent=2)+'\n')
# Mask technical values in complete sentences so translation retains context.
# The masks are checked before restoration; malformed output is rejected, never shipped.
keep=re.compile(r'`[^`]*`|https?://[^\s]+|[\w.+-]+@[\w.-]+\.[A-Za-z]+|\{[A-Za-z_0-9]+\}|\b[a-zA-Z]+(?:_[a-zA-Z0-9]+)+\b|\b[A-Z]{2,}[-_][A-Z0-9_-]+\b|\b\d+(?:[.,:/–-]\d+)*\b|\b(?:Garciloga|CodeZero|Faro|Stripe|Supabase|Vercel|Resend|WebP|Python|JavaScript|TypeScript|Customer Success|Starter|Enterprise|Pro|RFC|CFDI|SAT|PAC|IVA|MXN|USD|XML|PDF|CSV|PNG|JPG|GRC|ISO|IT|GRR|NRR|ROI|NPS|CSAT|ATS|QBR|EBR|DNS|TLS|DKIM|SPF|DMARC|RTO|RPO|BI|UTC|EN|PT|FR|LIF|AC|API|RLS|SELECT|GRANT|SoA|STAR)\b')
plans2={};masked=[]
for source,text in english.items():
 if re.match(r'[\w.+-]+@[\w.-]+\.[A-Za-z]+;',source) or text in ['https://','[A-ZÑ&a-zñ]{3,4}[0-9]{6}[A-Za-z0-9]{3}']:
  plans2[source]=[('raw',source,{})];continue
 parts=[]
 for bit in re.split(r'([|;]|(?<=[.!?])\s+)' ,text):
  if not bit:continue
  if bit in ['|',';'] or not re.search('[A-Za-z]',bit):parts.append(('raw',bit,{}));continue
  tokens={}
  def mask(m):
   key=f'ZXQ{len(tokens)}QXZ';tokens[key]=m.group(0);return key
  value=keep.sub(mask,bit)
  parts.append(('segment',value,tokens));masked.append(value)
 plans2[source]=parts
masked=list(dict.fromkeys(masked))
for lang in ['pt','fr']:
 translated=run('en',lang,masked)
 fallback={};chunks=[]
 for parts in plans2.values():
  for kind,bit,tokens in parts:
   if kind=='raw' or all(translated[bit].count(k)==1 for k in tokens):continue
   bits=re.split(r'(ZXQ\d+QXZ)',bit);fallback[bit]=bits
   chunks.extend(x.strip() for x in bits if x and x not in tokens and re.search('[A-Za-z]',x))
 if chunks:
  print('checked technical-token fallback',lang,len(fallback),flush=True)
  fragments=run('en',lang,list(dict.fromkeys(chunks)))
 result={}
 for source,parts in plans2.items():
  values=[]
  for kind,bit,tokens in parts:
   if kind=='raw':values.append(bit);continue
   if bit in fallback:
    rendered=[]
    for chunk in fallback[bit]:
     if chunk in tokens:rendered.append(tokens[chunk]);continue
     if not re.search('[A-Za-z]',chunk):rendered.append(chunk);continue
     lead=chunk[:len(chunk)-len(chunk.lstrip())];trail=chunk[len(chunk.rstrip()):]
     rendered.append(lead+fragments[chunk.strip()]+trail)
    value=''.join(rendered)
   else:
    value=translated[bit]
    for key,original in tokens.items():value=value.replace(key,original)
   lead=bit[:len(bit)-len(bit.lstrip())];trail=bit[len(bit.rstrip()):]
   values.append(lead+value.strip()+trail)
  result[source]=html.unescape(re.sub(r'&\s*#\s*(\d+)\s*;', r'&#\1;', ''.join(values)))
  result[source]=re.sub(r'e-\s+mail', 'e-mail', result[source], flags=re.I)
  if english[source].startswith('No. '):
   result[source]=re.sub(r'^(?:No|Não|Non|C’est pas vrai|C\'est pas vrai)\. ', 'Não. ' if lang=='pt' else 'Non. ', result[source])
 result.update(overrides.get(lang,{}))
 (root/f'{lang}-complete.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print('written reviewed',lang,len(result),flush=True)
