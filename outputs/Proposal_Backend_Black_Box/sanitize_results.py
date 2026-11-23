import json,re
from pathlib import Path
names=['bruno_results_96','bruno_99_100','bruno_101_119','bruno_120_121','bruno_122_123','bruno_124_127','bruno_alt44','bruno_alt45']; results={}
for name in names:
 for r in json.loads(Path('tmp/'+name+'.json').read_text(encoding='utf8'))[0]['results']:
  ident=re.match(r'BB-\d+',r['name']);
  if not ident: continue
  id=ident.group(); n=int(id[3:]);
  if name=='bruno_alt44' and n!=44: continue
  tests=[{'description':t['description'],'status':t['status'],'error':t.get('error')} for t in r['testResults']]; data=r.get('response',{}).get('data'); facts=[]
  if isinstance(data,dict):
   for key in ['user','reservation','order','rental','refund','fine','dispute']:
    v=data.get(key)
    if isinstance(v,dict):
     for sub in ['status','role']:
      if isinstance(v.get(sub),str): facts.append(key+'.'+sub+'='+v[sub])
   if 'ok' in data and isinstance(data['ok'],bool): facts.append('ok='+str(data['ok']).lower())
   if isinstance(data.get('persistenceMode'),str): facts.append('persistenceMode='+data['persistenceMode'])
   if id=='BB-003': facts.append('paths tersedia='+str(bool(data.get('paths'))).lower())
   if id in ('BB-044','BB-100','BB-119','BB-123'): facts.append('checkout.redirectUrl tersedia='+str(bool(data.get('checkout',{}).get('redirectUrl'))).lower())
  results[id]={'id':id,'name':r['name'],'http':r.get('response',{}).get('status'),'passed':all(t['status']=='pass' for t in tests) and bool(tests),'tests':tests,'facts':facts,'source':name}
assert len(results)==127,(len(results),sorted(set('BB-%03d'%i for i in range(1,128))-set(results)))
out=Path(r'outputs\Proposal_Backend_Black_Box\hasil_bruno_127_terlindung.json'); out.write_text(json.dumps({'environment':'demo-in-memory; Midtrans Sandbox','executionDate':'2026-11-23','cases':[results['BB-%03d'%i] for i in range(1,128)]},indent=2,ensure_ascii=False),encoding='utf8')
print('cases',len(results),'pass',sum(x['passed'] for x in results.values()),'fail',sum(not x['passed'] for x in results.values()),'file',out.resolve())
