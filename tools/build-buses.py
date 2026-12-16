# Controlante: rebuild the city bus data (the BUS block in public/core.js) from Västtrafik's GTFS feed.
#
# 1. Download the feed (no key needed): https://files.mobilitydatabase.org/mdb-3248/latest.zip
#    (the Mobility Database's copy of https://opendata.samtrafiken.se/gtfs/vt/vt.zip)
# 2. unzip latest.zip -d vt
# 3. python3 tools/build-buses.py vt bus.js
# 4. Replace the line starting "const BUS=" in public/core.js with the contents of bus.js.
#
# Keeps bus lines whose stops all lie on the map and that run 20+ daytime (06–20) trips each way.
# Per direction: the main stop pattern and the median scheduled seconds between stops.
import csv, sys, json, statistics, collections
D=sys.argv[1]; OUT=sys.argv[2]
LA=(57.625,57.81); LO=(11.82,12.105)            # the map's bounds
inb=lambda s: s and LA[0]<s[1]<LA[1] and LO[0]<s[2]<LO[1]
rd=lambda f: csv.DictReader(open(f'{D}/{f}',encoding='utf-8-sig',newline=''))
routes={}
for r in rd('routes.txt'):
    t=r['route_type']
    if t=='900': routes[r['route_id']]=('Tram',r['route_short_name'])
    elif t=='700' and not r['route_desc']: routes[r['route_id']]=('Bus',r['route_short_name'])
stops={}
for s in rd('stops.txt'): stops[s['stop_id']]=[s['stop_name'],float(s['stop_lat']),float(s['stop_lon']),s['parent_station']]
def st(i):
    s=stops.get(i)
    while s and s[3] and s[3] in stops: s=stops[s[3]]
    return s
trips={}
for t in rd('trips.txt'):
    r=routes.get(t['route_id'])
    if r: trips[t['trip_id']]=[r[0],r[1],t['direction_id'],[]]
sec=lambda x:(lambda h,m,s:h*3600+m*60+s)(*map(int,x.split(':')))
with open(f'{D}/stop_times.txt',encoding='utf-8-sig') as f:
    h=f.readline().strip().split(',');I={k:i for i,k in enumerate(h)}
    for l in f:
        k=l.find(',');t=trips.get(l[:k])
        if not t: continue
        c=l.rstrip('\n').split(',')
        t[3].append((int(c[I['stop_sequence']]),c[I['stop_id']],sec(c[I['arrival_time']] or c[I['departure_time']])))
groups=collections.defaultdict(dict)
for ty,ref,d,sts in trips.values():
    if len(sts)<2: continue
    sts.sort()
    S=[st(i) for _,i,_ in sts]
    if not all(inb(s) for s in S): continue
    names=[];times=[];pos=[]
    for (_,i,tm),s in zip(sts,S):
        if names and names[-1]==s[0]: continue
        names.append(s[0]);times.append(tm);pos.append((s[1],s[2]))
    if len(names)<2: continue
    g=groups[(ty,ref,d)].setdefault('>'.join(names),{'names':names,'pos':pos,'runs':[]})
    g['runs'].append(times)
out={'feed':'','stops':{},'lines':{}};P=collections.defaultdict(list)
for r in rd('feed_info.txt'): out['feed']=r['feed_version']
for (ty,ref,d),g in groups.items():
    pats=list(g.values());most=max(len(p['runs']) for p in pats)
    main=sorted([p for p in pats if len(p['runs'])>=most*.3],key=lambda p:(-len(p['names']),-len(p['runs'])))[0]
    runs=[r for r in main['runs'] if 6*3600<=r[0]<20*3600] or main['runs']
    gaps=[int(statistics.median(r[i+1]-r[i] for r in runs)) for i in range(len(main['names'])-1)]
    for n,p in zip(main['names'],main['pos']): P[n].append(p)
    out['lines'].setdefault(('' if ty=='Tram' else 'bus ')+ref,[]).append({'type':ty,'to':main['names'][-1],'s':main['names'],'g':gaps,'trips':len(runs),'all':len(main['runs'])})
for n,ps in P.items(): out['stops'][n]=[round(sum(p[0] for p in ps)/len(ps),5),round(sum(p[1] for p in ps)/len(ps),5)]
RAW=out

core=open('public/core.js',encoding='utf-8').read() if len(sys.argv)<4 else open(sys.argv[3],encoding='utf-8').read()
import re
tram_stops=set(json.loads(re.sub(r'([{,])\s*(feed|stops|lines)\s*:',r'\1"\2":',core[core.index('const TR=')+9:core.index('\nconst ',core.index('const TR='))].strip().rstrip(';')))['stops'])
bus={};stops={}
for k,ds in RAW['lines'].items():
    if not k.startswith('bus ') or min(d['trips'] for d in ds)<20: continue
    bus[k[4:]]=[{'to':d['to'],'s':d['s'],'g':d['g']} for d in ds]
    for d in ds:
        for n in d['s']:
            if n not in tram_stops: stops[n]=RAW['stops'][n]
open(OUT,'w',encoding='utf-8').write('const BUS='+json.dumps({'feed':RAW['feed'],'stops':stops,'lines':bus},ensure_ascii=False,separators=(',',':'))+';\n')
print(len(bus),'bus lines,',len(stops),'new stops')
