import json,sys,subprocess
# usage: mk.py name "lines|..." keys-json [durs-from-prefix offset]
def build(name,lines,keys,durs):
    S=[];a=0.05
    for x in durs: S.append({"a":round(a,3),"d":round(x,3)}); a+=x+0.08
    c={"S":S,"LINES":[{"w":l.split(),"k":k} for l,k in zip(lines,keys)],"D":round(S[-1]["a"]+max(durs[-1],3.2)+0.6,2)}
    json.dump(c,open(f"/tmp/U/{name}.json","w"))
