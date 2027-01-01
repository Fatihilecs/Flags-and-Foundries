"""Generate neutral audio test signals, no soundtrack or third-party recordings."""
from pathlib import Path
import json, math, random, re, subprocess, struct

def render(name, samples):
    subprocess.run(["ffmpeg","-loglevel","error","-y","-f","s16le","-ar","24000","-ac","1","-i","-",
                    "-b:a","64k","resources/audio/"+name+".mp3"],input=samples,check=True)
banks={}
for key,values in re.findall(r'\["(\w+)", (\[\[.*?\]\])\]',Path("src/audio/Sprites.ts").read_text()):
    banks.setdefault(key,[]).extend(json.loads(values))
assert len(banks)==4
rng=random.Random(52)
for key,events in banks.items():
    samples=bytearray(48000*max(16,math.ceil(max(x+y for x,y in events))+1))
    for start,duration in events:
        for n in range(int(duration*24000)):
            t=n/24000
            sample=math.sin(2*math.pi*490*t)*math.exp(-55*t)*0.12+rng.uniform(-0.05,0.05)*math.exp(-6*t)
            struct.pack_into("<h",samples,2*(round(start*24000)+n),int(sample*32767))
    render(key,samples)
for name in "menu opening diplomacy industry peace tension war decline victory defeat".split():
    # A soft wind-like bed lets contributors test routing, transitions and seeking.
    samples=bytearray(48000*24)
    level=0
    for n in range(len(samples)//2):
        level=.978*level+rng.uniform(-32,32)
        struct.pack_into("<h",samples,2*n,int(level))
    render(name,samples)
