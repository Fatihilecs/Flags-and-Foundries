# The contents of this file are subject to the Common Public Attribution
# License Version 1.0 (the "License"). You may not use this file except in
# compliance with the License. You may obtain a copy of the License at
# https://opensource.org/license/CPAL-1.0 or in LICENSE.md.
# The License is based on the Mozilla Public License Version 1.1 but Sections
# 14 and 15 have been added to cover use of software over a computer network
# and provide for limited attribution for the Original Developer. In addition,
# Exhibit A has been modified to be consistent with Exhibit B.
# Software distributed under the License is distributed on an "AS IS" basis,
# WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License
# for the specific language governing rights and limitations under the License.
# The Original Code is the original Flags & Foundries community edition
# software and additions by Fatihilecs. Pre-existing WarFront.io code and
# other third-party portions retain their own licenses.
# The Initial Developer and Original Developer is Fatihilecs.
# Portions created by Fatihilecs are Copyright (c) 2027 Fatihilecs.
# All Rights Reserved.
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
