import json,sys,subprocess,os
END="That's Arovenna."
ST={
"jay":dict(name="Jay",hair="short",hairC="#1b1210",skin="#8d5a3b",shirt="#e0702a",glasses=False,sky=["#1f3a3a","#08171a"],floor="#3b3f4a",
 hook="Payday to <em>$43</em><br>in 12 days.",itemStyle="bill",
 items=["Rent","Takeout","Stream+","Coffee x14","Concert","Gas","New shoes","Game pass","Rideshare","Snacks","Gift","Late fee"],
 card=dict(t="BALANCE",n="$43",s="12 DAYS TO PAYDAY"),goal="$1,000 SAFETY NET",camps=["$250","$500","$1,000"],
 boards=[dict(at=0,from_=43,to=43,label="DOLLARS LEFT",color="#ff5a4a",pre="$"),dict(at=1,from_=0,to=2000,label="PAYCHECK",pre="$"),
  dict(at=2,from_=2000,to=43,label="DOLLARS LEFT",color="#ff5a4a",pre="$"),dict(at=4,from_=1,to=1,label="GOAL THIS YEAR"),
  dict(at=6,until=7,from_=0,to=1000,label="SAVED",pre="$",lin=True,extra=.3)],
 lines=["This is Jay.","Every payday, he swears he'll save.","12 days later, he's down to $43.","Not because he's bad with money. He never had a target.","So he picks one mountain. A $1,000 safety net.","Breaks it into camps.","And climbs a little every payday.","Month 5. Summit.",END],
 keys=[[2],[1,4,5],[0,1,6,7],[4,5,10],[4,5,7,8],[3],[3,5],[0,1,2],[1]]),
"priya":dict(name="Priya",hair="ponytail",hairC="#120c0a",skin="#b0784f",shirt="#7a3fb0",glasses=False,sky=["#3a1f4a","#140a1e"],floor="#3a2b3a",
 hook="4 gym sign-ups.<br><em>0 workouts.</em>",itemStyle="note",
 items=["Leg day","2hr lift","HIIT","Abs x500","Cardio","5am spin","Meal prep","No carbs","Yoga","Push day","Pull day","Stretch"],
 card=dict(t="WEEK",n="3",s="GHOSTED"),goal="RUN A 5K",camps=["1K","3K","5K"],
 boards=[dict(at=0,from_=0,to=0,label="WORKOUTS DONE",color="#ff5a4a"),dict(at=1,from_=0,to=4,label="GYM SIGN-UPS"),
  dict(at=2,from_=12,to=0,label="WORKOUTS LEFT",color="#ff5a4a"),dict(at=4,from_=1,to=1,label="GOAL THIS YEAR"),
  dict(at=6,until=7,from_=0,to=84,label="DAYS MOVED",lin=True,extra=.3)],
 lines=["This is Priya.","She's joined the gym 4 times this year.","Every time, she ghosts it by week 3.","Not because she's weak. 2 hours a day was never real.","So she picks one mountain. Run a 5K.","Breaks it into camps.","And starts with 10 minutes a day.","Week 12. 5K.",END],
 keys=[[2],[4,5,6],[3,6,7],[3,4,6,7],[5,6,7],[3],[3,4],[0,1,2],[1]]),
"leo":dict(name="Leo",hair="curly",hairC="#c98a3a",skin="#f0c8a8",shirt="#2a6fd6",glasses=True,sky=["#14304a","#070f1c"],floor="#2b2f3a",
 hook="37 tabs open.<br><em>0 started.</em>",itemStyle="tab",
 items=["Start a podcast","Learn guitar","Write a book","Learn Japanese","Build an app","YouTube channel","Online store","Learn to code","Newsletter","Learn piano","Day trading","Film a short"],
 card=dict(t="TIME",n="3AM",s="STILL PLANNING"),goal="LAUNCH THE NEWSLETTER",camps=["Name it","Issue 1","Live"],
 boards=[dict(at=0,from_=0,to=0,label="IDEAS STARTED",color="#ff5a4a"),dict(at=1,from_=0,to=37,label="TABS OPEN"),
  dict(at=2,from_=0,to=0,label="IDEAS STARTED",color="#ff5a4a"),dict(at=4,from_=37,to=1,label="TABS OPEN"),
  dict(at=6,until=7,from_=0,to=60,label="DAYS IN A ROW",lin=True,extra=.3)],
 lines=["This is Leo.","He has 37 tabs of big ideas open.","At 3 AM, he's still planning. Zero started.","Not because he's lazy. Too many goals is no goal.","So he closes the tabs and picks one mountain.","Breaks it into camps.","And does one small thing a day.","Day 60. It's live.",END],
 keys=[[2],[2,3,5,6],[1,2,5,6,7],[3,4,5,6,9],[3,4,8],[3],[3,4,5],[0,1,3,4],[1]]),
}
def build(key,durs,out):
    c=dict(ST[key]);S=[];a=0.05
    for x in durs: S.append({"a":round(a,3),"d":round(x,3)}); a+=x+0.08
    c["boards"]=[{("from" if k=="from_" else k):v for k,v in b.items()} for b in c["boards"]]
    c["S"]=S;c["LINES"]=[{"w":l.split(),"k":k} for l,k in zip(c.pop("lines"),c.pop("keys"))];c["D"]=round(S[-1]["a"]+max(durs[-1],3.2)+0.6,2)
    json.dump(c,open(out,"w"))
if __name__=="__main__":
    key=sys.argv[1]
    if len(sys.argv)>2 and sys.argv[2]=="real":
        off={"jay":0,"priya":9,"leo":18}[key]
        d=[float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f"/tmp/vo/Et_{off+i}.wav"])) for i in range(9)]
        build(key,d,f"/tmp/D/{key}.json")
    else: build(key,[.7,2.3,2.3,3,2,1.1,1.5,1.5,4],f"/tmp/D/{key}.json")
