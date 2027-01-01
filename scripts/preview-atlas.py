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
"""Build original development terrain from the MIT gameplay grids. Requires numpy and opencv-python-headless."""
import cv2 as cv
import numpy as np
from pathlib import Path

cv.setNumThreads(1)
root = Path('resources/atlas')
def save(file, pixels):
    options = [cv.IMWRITE_WEBP_QUALITY, 80] if file.suffix == '.webp' else [cv.IMWRITE_PNG_COMPRESSION, 6]
    assert cv.imwrite(str(file), pixels, options)
def resize(im,w,h):
    return cv.resize(im,(w,h),interpolation=cv.INTER_LINEAR)

rng=np.random.default_rng(3201)
materials=np.stack([resize(rng.integers(0,256,(n,n),dtype=np.uint8),1024,1024)
                    for n in (192,256,64,128)],axis=-1)
save(root/'materials.png',materials)
for name in ('europe','world','regional'):
    src='Europe' if name=='europe' else 'World'
    grid=cv.imread('resources/maps/'+src+'.png',cv.IMREAD_GRAYSCALE)
    if name=='regional':
        grid=cv.resize(grid[160:400,1200:1680],(1920,960),interpolation=cv.INTER_NEAREST)
    h,w=grid.shape
    palette=np.array([[31,62,82],[43,85,103],[59,107,121],[96,140,149],
                      [155,144,121],[142,152,108],[119,144,103],[151,166,118]],np.uint8)
    ids=np.rint(grid/36.43).astype(np.uint8)
    heights=np.array([0,0,0,0,135,86,55,28],np.uint8)[ids]
    heights=cv.GaussianBlur(heights,(7,7),1.2)
    rgb=palette[ids].astype(np.int16)
    shade=np.clip(cv.Sobel(heights,cv.CV_16S,1,0)//5,-35,35)
    rgb=np.clip(rgb+shade[:,:,None],0,255).astype(np.uint8)
    bgr=cv.cvtColor(rgb,cv.COLOR_RGB2BGR)
    dest=root/name
    dest.mkdir(exist_ok=True)
    if name=='europe':heights=resize(heights,2*w,2*h)
    (dest/'heights.bin').write_bytes(heights.tobytes())
    if name!='regional':
        save(dest/'base.webp',resize(bgr,2560,heights.shape[0]))
        urban=np.zeros((2560 if name=='europe' else 2240,2560,4),np.uint8)
        save(dest/'urban.png',urban)
    # 192px interior plus four texels of padding on each edge.
    large=resize(bgr,w*192//80,h*192//80)
    large=cv.copyMakeBorder(large,4,4,4,4,cv.BORDER_REPLICATE)
    for y in range(h//80):
        for x in range(w//80):
            save(dest/f'{y*(w//80)+x}.webp',large[y*192:y*192+200,x*192:x*192+200])
    print(name,w,h,flush=True)
