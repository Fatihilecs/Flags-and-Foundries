#version 300 es
/*
The contents of this file are subject to the Common Public Attribution
License Version 1.0 (the "License"). You may not use this file except in
compliance with the License. You may obtain a copy of the License at
https://opensource.org/license/CPAL-1.0 or in LICENSE.md.
The License is based on the Mozilla Public License Version 1.1 but Sections
14 and 15 have been added to cover use of software over a computer network
and provide for limited attribution for the Original Developer. In addition,
Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an "AS IS" basis,
WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License
for the specific language governing rights and limitations under the License.
The Original Code is the original Flags & Foundries community edition
software and additions by Fatihilecs. Pre-existing WarFront.io code and
other third-party portions retain their own licenses.
The Initial Developer and Original Developer is Fatihilecs.
Portions created by Fatihilecs are Copyright (c) 2027 Fatihilecs.
All Rights Reserved.
*/
precision highp float;
precision highp int;
uniform highp sampler2D baseMap;
uniform highp sampler2DArray pages;
uniform highp sampler2D lookup;
uniform highp sampler2D territory;
uniform highp usampler2D owners;
uniform highp sampler2D palette;
uniform highp sampler2D noiseMap;
uniform highp sampler2D elevation;
uniform highp sampler2D regional;
uniform int hasRegion;
uniform highp sampler2D material;
uniform highp sampler2D urban;
uniform vec2 dimensions;
uniform vec4 display;
uniform int paletteMode;

// Grade the visible pass only. ID and depth targets stay bit-exact.
vec3 mapInk(vec3 colour, float sea) {
    if ((paletteMode & 1) != 0) {
        vec3 waterInk = vec3(.47,.59,.61) + colour * vec3(.81,.43,.35);
        vec3 landInk = colour * vec3(.97,.93,.88) + vec3(.058,.049,.043);
        colour = mix(landInk,waterInk,sea);
    }
    if (paletteMode >= 2) {
        colour = colour * vec3(.54,.59,.69) + vec3(.028,.039,.052);
        colour *= 1. - sea * .34;
    }
    return colour;
}
uniform float zoom;
uniform float seconds;
uniform vec2 oceanStyle;
uniform vec2 viewport;
uniform int mode;
uniform int borderStyle;
uniform highp sampler2D cachedUV;
uniform highp sampler2D cachedDepth;
uniform highp sampler2D cachedSurface;
in float waterMotion;
uniform vec4 camera;
uniform vec2 relief;
in vec2 sourceUV;
vec2 uv;
in vec3 sphere;
in vec3 sourcePosition;
out vec4 outColor;

// Neighbours use disjoint cache slots. Fade into the parent near a page
// edge until both sides have finished decoding, never into a blank tile.
float neighbour(ivec2 p, ivec2 limit, int offset) {
    p = clamp(p,ivec2(0),limit-1);
    return texelFetch(lookup,p+ivec2(0,offset),0).g;
}

vec4 pageAt(vec4 base, vec2 coord, ivec2 limit, int offset, float weight) {
    if (weight <= 0.) return base;
    ivec2 p = clamp(ivec2(coord),ivec2(0),limit-1);
    vec2 address = texelFetch(lookup,p+ivec2(0,offset),0).rg;
    if (address.x == 0.) return base;
    vec2 local = clamp(coord-vec2(p),0.,1.);
    vec2 d = min(local,1.-local);
    vec2 side = step(.5,local)*2.-1.;
    float fade = address.y;
    if (d.x < .085) fade = min(fade,neighbour(p+ivec2(int(side.x),0),limit,offset)+smoothstep(0.,.085,d.x));
    if (d.y < .085) fade = min(fade,neighbour(p+ivec2(0,int(side.y)),limit,offset)+smoothstep(0.,.085,d.y));
    float slice = floor(address.x*255.+.5)-1.;
    vec4 page = textureLod(pages,vec3((local*192.+4.)/200.,slice),0.);
    return mix(base,page,weight*fade);
}

const uint water = 65534u;
const uint neutral = 65535u;

uint ownerAt(ivec2 p) {
    return texelFetch(owners,clamp(p,ivec2(0),ivec2(dimensions)-1),0).r;
}

vec3 playerColour(uint id) {
    return texelFetch(palette,ivec2(id & 255u,id >> 8u),0).rgb;
}

int strongest(vec4 v) {
    int a = v.x >= v.y ? 0 : 1;
    int b = v.z >= v.w ? 2 : 3;
    return v[a] >= v[b] ? a : b;
}

// Separable cubic B-spline and its derivative. High uses a broader
// compact polynomial to round bends, with the same line width.
void kernel(float t, out vec4 w, out vec4 dw) {
    float v = 1.-t;
    w = vec4(v*v*v,4.-6.*t*t+3.*t*t*t,4.-6.*v*v+3.*v*v*v,t*t*t)/6.;
    dw = vec4(-v*v,-4.*t+3.*t*t,4.*v-3.*v*v,t*t)*.5;
    if (borderStyle == 2) {
        vec4 x = vec4(t+1.,t,t-1.,t-2.);
        vec4 u = 1.-.25*x*x;
        vec4 a = u*u;
        vec4 da = -x*u;
        float sum = dot(a,vec4(1.));
        w = a/sum;
        dw = (da-w*dot(da,vec4(1.)))/sum;
    }
}

vec3 political(vec3 land, vec2 cells, float sea) {
    float close = smoothstep(.9,5.8,zoom);
    vec4 owner = zoom >= 3.5 ? vec4(0.) : texture(territory,uv);
    float border = smoothstep(.925,.985,owner.a);
    float luminance = dot(land,vec3(.27,.58,.15));
    if (borderStyle == 0 && zoom < 3.5) {
        owner = texelFetch(territory,clamp(ivec2(cells),ivec2(0),ivec2(dimensions)-1),0);
        border = smoothstep(.925,.985,owner.a);
    } else if (zoom < 1.5) {
        vec2 d = min(fwidth(uv),5./dimensions) * .31;
        vec4 avg = texture(territory,uv+d)+texture(territory,uv-d)
                 + texture(territory,uv+vec2(d.x,-d.y))+texture(territory,uv-vec2(d.x,-d.y));
        owner = mix(owner,avg*.25,.57);
    }
    float fill = display.x == 1. ? .04 : display.x == 2. ? .77 : mix(.84,display.w,close);
    vec3 dye = owner.rgb * (.69+.73*luminance);
    vec3 farColour = mix(land,dye,clamp(owner.a*max(fill,border*.85),0.,1.));
    if (zoom <= 1.5) return farColour;

    // Derivatives in CSS pixels account for perspective, terrain slope and
    // screen density. Evaluate them before any per-fragment branches.
    mat2 footprint = mat2(dFdx(cells),dFdy(cells))*display.z;
    float coastWidth = length(vec2(dFdx(sea),dFdy(sea)))*display.z;
    float detail = smoothstep(1.5,3.5,zoom);
    vec2 q = cells-.5;
    ivec2 p = ivec2(floor(q));
    uvec4 ids = uvec4(ownerAt(p),ownerAt(p+ivec2(1,0)),ownerAt(p+ivec2(0,1)),ownerAt(p+ivec2(1)));
    float light = .60+.95*luminance;
    if (all(equal(ids,uvec4(ids.x)))) {
        if (ids.x >= water) return mix(farColour,land,detail);
        vec3 tint = playerColour(ids.x)*light;
        return mix(farColour,mix(land,tint,fill*(1.-sea)),detail);
    }

    // A single continuous field on both sides of a frontier. Group the
    // contributions of all corners with the same owner, even at a junction
    // where three or four different territories meet. Sea and neutral cells
    // have no political colour and share the same outer boundary.
    bvec4 ocean = equal(ids,uvec4(water));
    ids += uvec4(ocean); // 65534 (water) becomes 65535 (unclaimed).
    if (all(equal(ids,uvec4(neutral)))) return mix(farColour,land,detail);
    vec2 r = fract(q);
    // Sharp mode follows the cell edges. A softer interpolation rounds
    // staircase corners without changing tile ownership or picking.
    if (borderStyle == 0) {
        int nearest = (r.x >= .5 ? 1 : 0) + (r.y >= .5 ? 2 : 0);
        uint id = ids[nearest];
        if (id >= water) return mix(farColour,land,detail);
        vec2 scale = max(vec2(.00001),vec2(length(vec2(footprint[0].x,footprint[1].x)),
                                           length(vec2(footprint[0].y,footprint[1].y))));
        vec2 edge = abs(r-.5)/scale;
        bool line = (ids[nearest ^ 1] != id && edge.x < .83) ||
                    (ids[nearest ^ 2] != id && edge.y < .83);
        vec3 dye = playerColour(id);
        vec3 result = mix(land,dye*light,fill*(1.-sea));
        if (line) result = mix(result,dye*.105+vec3(.047,.044,.047),.88*(1.-sea));
        return mix(farColour,result,detail);
    }
    // Reconstruct a continuous ownership field in map space. A 4x4 stencil
    // follows the direction of neighbouring steps, including across tile edges.
    // Only the four local candidates can win, so no remote colour leaks in.
    vec4 wx, wy, dx, dy;
    kernel(r.x, wx, dx);
    kernel(r.y, wy, dy);
    vec4 scores = vec4(0.), gx = vec4(0.), gy = vec4(0.);
    for (int j=0; j<4; ++j) {
        vec4 row = vec4(0.), slope = vec4(0.);
        for (int i=0; i<4; ++i) {
            uint id = ownerAt(p+ivec2(i-1,j-1));
            vec4 matchId = vec4(equal(ids,uvec4(id >= water ? neutral : id)));
            row += matchId*wx[i];
            slope += matchId*dx[i];
        }
        scores += row*wy[j];
        gx += slope*wy[j];
        gy += row*dy[j];
    }
    // A row one tile wide must still have a winning centre line between
    // successive samples of the broader field.
    if (borderStyle == 2) {
        for (int i=0; i<4; ++i) {
            vec4 m = vec4(equal(ids,uvec4(ids[i])));
            scores[i] += .09*mix(mix(m.x,m.y,r.x),mix(m.z,m.w,r.x),r.y);
            gx[i] += .09*mix(m.y-m.x,m.w-m.z,r.y);
            gy[i] += .09*mix(m.z-m.x,m.w-m.y,r.x);
        }
    }
    // Preserve the centre of a thin spit or a single-tile enclave.
    // Do not sharpen the ordinary shared edge: the kernel already describes
    // its curvature and its derivative, including at tile junctions.
    ivec2 offset = ivec2(floor(r+.5));
    int nearest = offset.x+2*offset.y;
    vec2 delta = r-vec2(offset);
    if (dot(delta,delta)<.16) {
        ivec2 tile = p+offset;
        uint id = ids[nearest];
        int adjacent = int(ownerAt(tile+ivec2(1,0))==id)+int(ownerAt(tile-ivec2(1,0))==id)
                     + int(ownerAt(tile+ivec2(0,1))==id)+int(ownerAt(tile-ivec2(0,1))==id);
        float core = max(0.,1.-dot(delta,delta)*6.25);
        bool corridor = (ownerAt(tile+ivec2(1,0))==id && ownerAt(tile-ivec2(1,0))==id)
                     || (ownerAt(tile+ivec2(0,1))==id && ownerAt(tile-ivec2(0,1))==id);
        float size = adjacent==0 ? .67 : adjacent==1 ? .4 : adjacent==2 && corridor ? .12 : 0.;
        vec4 boost = vec4(equal(ids,uvec4(id)))*size*core;
        scores += boost*core;
        gx -= boost*25.*delta.x;
        gy -= boost*25.*delta.y;
    }
    int best = strongest(scores);
    int other = strongest(scores*vec4(notEqual(ids,uvec4(ids[best]))));
    vec2 gradient = vec2(gx[best]-gx[other],gy[best]-gy[other]);
    float distancePx = (scores[best]-scores[other])/max(.08/zoom,length(gradient*footprint));
    float halfPixel = .5/max(.4,display.z);
    float stroke = 1.-smoothstep(max(0.,.8-halfPixel),.8+halfPixel,distancePx);
    bool claimed = ids[best] < water;
    vec3 base = playerColour(claimed ? ids[best] : ids[other]);
    float wash = 1.-smoothstep(.0,min(4.6,.56*zoom),distancePx);
    float coat = claimed ? max(fill,.72*wash) : 0.;
    vec3 result = mix(land,base*light,coat*(1.-sea));

    // Clip the line to the high-resolution coast. Along a coastal cell,
    // let the visible shore carry the stroke where it cuts into the land.
    stroke *= 1.-smoothstep(.25,.62,sea);
    if (any(ocean) && claimed) {
        float shore = abs(sea-.38)/max(.08,coastWidth);
        stroke = max(stroke,.85*(1.-smoothstep(.24,1.19,shore))*(1.-smoothstep(.56,.95,sea)));
    }
    vec3 ink = base*.105 + vec3(.047,.044,.047);
    result = mix(result,ink,stroke*.88);
    return mix(farColour,result,detail);
}

// Crossed wave trains, capillary ripples and a view-dependent sun reflection.
vec3 ocean(vec3 base, vec2 cells, vec3 n, float sea, float day) {
    if (oceanStyle.x <= 0.) {
        float spec = max(0.,dot(n,normalize(vec3(-.255,-.325,1.))));
        return base + sea*vec3(.21,.185,.14)*oceanStyle.y*pow(spec,65.);
    }
    vec2 wind = cells*vec2(.0078125,.0234375);
    vec2 swell = texture(noiseMap,wind+seconds*vec2(-.004,-.009)).rg-.5;
    float closeSea = smoothstep(2.,12.,zoom);
    vec2 chop = texture(noiseMap,wind.yx*vec2(1.7,4.)+seconds*vec2(-.023,.017)).rg-.5;
    vec2 slope = vec2(swell.x+chop.y,swell.y-chop.x)*.13;
    if (zoom > 2.) {
        vec2 phase = vec2(dot(cells,vec2(.19634954,.62)),dot(cells,vec2(-.49087385,.94)));
        vec2 wave = cos(phase-seconds*vec2(1.17,1.53));
        slope -= closeSea*(wave.x*vec2(.032,.099)+wave.y*vec2(-.038,.072));
        vec2 ripple = texture(noiseMap,wind*vec2(11.,16.)+seconds*vec2(.027,-.046)+swell*.054).rg-.5;
        slope += ripple.yx*vec2(.19,.24)*closeSea;
    }
    slope *= oceanStyle.x;
    vec3 normal = normalize(n+vec3(slope,0.));
    vec3 halfSun = normalize(vec3(-.255,-.325,.42+.5*1.178));
    // Keep the reflected path in view as the camera pitches toward the horizon.
    vec2 screen = (gl_FragCoord.xy/display.z-viewport*.5)/min(viewport.x,viewport.y);
    vec2 delta = mix(normal.xy-halfSun.xy,vec2(screen.x+.19,.28-screen.y)*vec2(.49,.21)+slope, smoothstep(.8,4.,zoom));
    float r = dot(delta,delta);
    float glow = exp2(-23.*r);
    float glitter = exp2(-490.*r);
    float fresnel = pow(1.-clamp(normal.z,0.,1.),3.);
    vec3 sky = vec3(.35,.64,.83);
    vec3 waterColour = mix(base,sky,.18*fresnel);
    waterColour *= 1.+dot(slope,vec2(-.64,-1.24))*(.48+closeSea);
    waterColour += vec3(1.,.87,.64)*oceanStyle.y*(.088*glow+.54*glitter)*smoothstep(.05,.42,day);
    // Wind-broken whitecaps travel along the crests of the displaced surface.
    if(closeSea>0.) {
        float crest=sin(dot(cells,vec2(.19634954,.62))-seconds*1.17+.62*chop.x)
            +.48*sin(dot(cells,vec2(-.49087385,.94))-seconds*1.53+.46*swell.y);
        float foam=smoothstep(1.18,1.61,crest+.49*chop.y+.4*swell.x);
        waterColour += closeSea*oceanStyle.x*(vec3(.12,.21,.235)*foam + vec3(.011,.028,.036)*crest);
    }
    float surf = smoothstep(.25,.51,swell.y+chop.x*.55)*(1.-smoothstep(.6,1.,sea));
    return mix(base,waterColour+vec3(.42,.53,.54)*surf*closeSea,sea);
}

void main() {
    vec3 position = sourcePosition;
    uv = sourceUV;
    gl_FragDepth = gl_FragCoord.z;
    if (mode == 4) {
        ivec2 pixel = ivec2(gl_FragCoord.xy);
        float depth = texelFetch(cachedDepth,pixel,0).r;
        if (depth >= 1.) discard;
        gl_FragDepth = depth;
        vec4 packedUV = texelFetch(cachedUV,pixel,0);
        uv = (packedUV.xy*65280.+packedUV.zw*255.)/65535.;
        position = vec3((gl_FragCoord.xy/display.z-viewport*.5)*vec2(1.,-1.),(1.-2.*depth)*camera.x*1.1);
    } else {
        if (sphere.z <= 0.) discard;
        if (mode == 3) {
            vec2 bits = floor(uv*65535.+.5);
            outColor = vec4(floor(bits/256.),mod(bits,256.))/255.;
            return;
        }
    }
    vec2 cells = uv * dimensions;
    if (mode == 2) {
        ivec2 tile = min(ivec2(cells),ivec2(dimensions)-1);
        outColor = vec4(tile.x & 255,tile.x >> 8,tile.y & 255,tile.y >> 8)/255.;
        return;
    }
    if (mode == 1) {
        outColor = texture(territory,uv);
        return;
    }
    vec3 n = normalize(mode == 4 ? position-vec3(0.,relief.y*camera.x,0.) : sphere);
    vec3 face = normalize(cross(dFdy(position),dFdx(position)));
    vec3 sun = normalize(vec3(-.51,-.65,.84));
    float day = max(0.,dot(n,sun));
    float slope = clamp(dot(face.z < 0. ? -face : face,sun)-dot(n,sun),-.6,.6);
    float detail = smoothstep(2.35,5.4,zoom);
    float tactical = smoothstep(5.,18.,zoom);
    vec3 colour;
    float sea;
    vec4 stored = vec4(0.,0.,0.,-1.);
    if (mode == 6 && waterMotion == 0.) stored = texelFetch(cachedSurface,ivec2(gl_FragCoord.xy),0);
    if (stored.a >= 0.) {
        colour = stored.rgb;
        sea = stored.a;
    } else {
        vec4 surface = texture(baseMap,uv);
        if (detail > 0.) surface = pageAt(surface,cells/80.,ivec2(dimensions/80.),0,detail);
        vec2 relative = cells-vec2(1200.,160.);
        vec2 edge = min(relative,vec2(480.,240.)-relative);
        float extra = hasRegion > 0 ? smoothstep(0.,4.,min(edge.x,edge.y))*smoothstep(10.,22.,zoom) : 0.;
        if (extra > 0.) surface = pageAt(surface,relative/20.,ivec2(24,12),16,extra);
        colour = surface.rgb;
        sea = smoothstep(.047,.12,colour.b-colour.r) * (1.-smoothstep(.4,.61,colour.r));
        if (zoom < 1.5 && display.y < .5) {
            if (sea > 0.) colour = ocean(colour,cells,n,sea,day);
            colour = political(colour,cells,0.)*(.76+.35*day);
            float edge = 1.-clamp(n.z,0.,1.);
            outColor = vec4(mapInk(mix(colour,vec3(.38,.74,.96),edge*edge*edge*.55),sea),1.);
            return;
        }
        float groundScale = dimensions.x == dimensions.y ? 1. : 3.85;
        float near = smoothstep(9.,35.,zoom/groundScale);
        if (sea < 1. && (detail > 0. || display.y > .5)) {
            vec2 st = cells/122.;
            vec2 weather = texture(noiseMap,st).rg;
            vec2 fine = texture(noiseMap,st*5.7).rg;
            float fleck = texture(noiseMap,st*19.9).g - .5;
            float rock = textureLod(elevation,uv,0.).r;
            if (extra > 0.) rock = mix(rock,textureLod(regional,relative/vec2(480.,240.),0.).r,extra);
            float grain = (fine.y-.5)*.07 + fleck*.085;
            colour *= 1.+detail*(1.-sea)*(slope*.14+grain*(.55+rock));

            // Persistent sub-grid materials. RGBA encodes crags, individual tree
            // crowns, roof blocks and field boundaries, respectively. Keep them fixed
            // in map coordinates so surfaces stay still under camera movements.
            // Use a consistent ground footprint on both the regional and world maps.
            float close = smoothstep(5.,19.,zoom)*(1.-extra*.45);
            if (zoom > 6.) {
                vec2 uvDetail = cells / 20.;
                vec4 micro = texture(material,uvDetail)-.5;
                vec4 fineDetail = texture(material,uvDetail*3.125)-.5;
                vec2 size = vec2(textureSize(urban,0));
                float town = textureLod(urban,groundScale == 1. ? uv : cells/size,0.).r;
                if (extra > 0.) {
                    float local = textureLod(urban,(relative*4.+vec2(0.,1280.))/size,0.).r;
                    town = mix(town,local,extra);
                }
                town = smoothstep(.26,.91,town);
                float woods = smoothstep(.005,.075,colour.g-colour.r+.024)*(1.-smoothstep(.34,.57,colour.g));
                float peaks = smoothstep(.25,.62,rock+.15*(weather.g-.5));
                vec2 weight = vec2(.27+.84*peaks,woods*(1.-peaks));
                vec2 granular = micro.rg + fineDetail.rg*(.55+.42*near);
                float emboss = dot(granular,weight);
                float strength = close*(1.-sea);
                colour *= 1.+strength*(1.-town)*(.84*emboss+.17*fleck);
                float openLand = (1.-town)*(1.-woods)*(1.-peaks);
                float fields = smoothstep(.19,.41,colour.g)*(1.-smoothstep(.53,.73,colour.r));
                float pattern = groundScale == 1. ? micro.a : fineDetail.a;
                colour += strength*openLand*fields*pattern*vec3(.20,.142,.074);
                // Rotate the street grid away from world axes. Fine roofs and
                // courtyard shadows remain stationary throughout a zoom or pan.
                vec2 blocks = mat2(.940,.341,-.341,.940) * (uvDetail*groundScale);
                vec2 gradX = dFdx(blocks);
                vec2 gradY = dFdy(blocks);
                if (town > .001) {
                    float roofs = textureGrad(material,blocks,gradX,gradY).b-.5;
                    float shade = textureGrad(material,blocks*2.3,gradX*2.3,gradY*2.3).b-.5;
                    vec3 townColour = mix(colour,vec3(.54,.485,.427),.27);
                    townColour *= 1.+(1.04+.30*near)*roofs+.39*shade;
                    colour = mix(colour,townColour,town*(1.-sea)*smoothstep(6.,22.,zoom));
                }
            }

            // Sample the sunward ridge and both valley walls in map space.
            if (tactical > 0. && sea < .98) {
                vec2 stepUV = vec2(1.6,2.1)/dimensions;
                float ridge = textureLod(elevation,uv-stepUV,0.).r;
                float back = textureLod(elevation,uv+stepUV,0.).r;
                float crest = textureLod(elevation,uv-stepUV*3.,0.).r;
                if (extra > 0.) {
                    vec2 extent = vec2(480.,240.);
                    vec2 offset = stepUV*dimensions;
                    ridge = mix(ridge,textureLod(regional,(relative-offset)/extent,0.).r,extra);
                    back = mix(back,textureLod(regional,(relative+offset)/extent,0.).r,extra);
                    crest = mix(crest,textureLod(regional,(relative-3.*offset)/extent,0.).r,extra);
                }
                float shade = smoothstep(.01,.15,max(ridge-rock,.46*(crest-rock)));
                float cavity = smoothstep(.0,.09,.5*(ridge+back)-rock);
                float sunlit = smoothstep(.015,.15,rock-ridge);
                vec3 direct = vec3(1.0,.88,.69)*(.23*sunlit+.18*slope);
                vec3 occlusion = vec3(.31,.25,.16)*shade + .18*cavity;
                colour *= 1.+tactical*(1.-sea)*(direct-occlusion);
            }

            // Local winter treatment. The regional latitude is approximated from
            // the equal-area projection rather than from the camera's orientation.
            if (display.y > .5) {
                float lat = abs(uv.y-.5)*180.;
                if (dimensions.x == dimensions.y) {
                    vec2 v = (cells-vec2(640.,712.25))/vec2(1747.,-1835.);
                    float c = 1.-dot(v,v)*.5;
                    lat = degrees(asin(.76604444*c + .64278761*v.y*sqrt(.5+.5*c)));
                }
                float winter = lat + rock*rock*58. + (weather.r-.5)*9. + (fine.g-.5)*4.5;
                float cover = smoothstep(39.,46.5,winter) * (1.-sea);
                float tone = dot(colour,vec3(.3,.55,.15));
                float frostLight = .21 + .92*tone + .17*smoothstep(.2,.6,tone) + grain*1.05;
                frostLight = min(.98,frostLight-.56*max(0.,frostLight-.84));
                vec3 frost = mix(vec3(.62,.70,.83),vec3(.97,.96,1.),smoothstep(.22,.90,frostLight))*frostLight;
                colour = mix(colour,frost,cover*(.97-.61*(1.-smoothstep(.13,.27,tone))));
                // Sparse wind-blown flakes fade with the snow cover and zoom.
                if (cover > .03 && detail > .0 && seconds > .0) {
                    vec2 air = gl_FragCoord.xy/(62.*display.z)+vec2(.21,-.59)*seconds;
                    vec2 grid = floor(air);
                    vec3 p = fract(grid.xyx*vec3(.1031,.1030,.0973));
                    p += dot(p,p.yzx+33.33);
                    vec3 rnd = fract((p.xxy+p.yxx)*p.zyx);
                    vec2 flake = fract(air)-.16-.68*rnd.xy;
                    flake.x += .083*sin(seconds*1.5+rnd.z*32.);
                    float snow = 1.-smoothstep(.002,.017+rnd.z*.038,length(flake));
                    colour = mix(colour,vec3(.95,.96,1.),snow*cover*detail*.52);
                }
            }
        }
        // Lossless linework is shaded after snow, before ownership and frontiers.
        // The first ramp widens the dark verge a little beyond the bright surface.
        float road = 1.-surface.a;
        if (road > .012) {
            float visibility = smoothstep(2.8,7.5,zoom);
            float verge = smoothstep(.03+.13*near,.31+.14*near,road);
            float lane = smoothstep(.31+.11*near,.68+.04*near,road);
            vec3 gravel = mix(vec3(.77,.68,.54),vec3(.49,.48,.48),display.y);
            // Road crossings continue over narrow rivers and straits. The source
            // excludes ferry routes, so deep water stays free of drawn lanes.
            gravel = mix(gravel,vec3(.87,.83,.73),sea);
            colour *= 1.-verge*visibility*(.32+.21*sea);
            colour = mix(colour,gravel,lane*visibility*(.53+.26*sea));
        }
    }
    if (mode == 5) {
        // Never freeze animated geometry, including mixed shoreline triangles.
        outColor = vec4(colour,waterMotion > 0. ? -1. : sea);
        return;
    }
    if (sea > 0.) colour = ocean(colour,cells,n,sea,day);
    float haze = smoothstep(.0,.5,-position.y/900.);
    colour = mix(colour,vec3(.70,.80,.89),.09*tactical*(1.-n.z)+.07*haze*tactical);
    colour = political(colour,cells,sea);
    colour *= mix(.76+.35*day,.99,detail);
    float rim = pow(1.-clamp(n.z,0.,1.),3.);
    colour = mix(colour,vec3(.38,.74,.96),rim*.55);
    // Blend the edge of the regional ocean into the rest of the globe.
    if (dimensions.x == dimensions.y) {
        vec2 margin = min(uv,1.-uv);
        float outside = 1.-smoothstep(0.,.043,min(margin.x,margin.y));
        colour = mix(colour,vec3(.054,.18,.26),sea*outside);
    }
    outColor = vec4(mapInk(colour,sea),1.);
}
