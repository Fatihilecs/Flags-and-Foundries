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

in vec2 corner;
uniform highp sampler2D elevation;
uniform highp sampler2D regional;
uniform int hasRegion;
uniform int mode;
uniform float zoom;
uniform float seconds;
uniform vec2 oceanStyle;
uniform highp usampler2D owners;
uniform vec2 dimensions;
uniform vec2 lod;
uniform vec2 span;
uniform vec2 relief;
uniform vec4 camera;
uniform vec2 origin;
uniform vec2 viewport;
out vec2 sourceUV;
out vec3 sphere;
out vec3 sourcePosition;
out float waterMotion;

float heightAt(vec2 cell) {
    if (any(lessThanEqual(cell,vec2(0.))) || any(greaterThanEqual(cell,dimensions))) return 0.;
    float h = textureLod(elevation,cell/dimensions,0.).r;
    if (hasRegion == 0 || zoom <= 10.) return h*h;
    vec2 relative = cell-vec2(1200.,160.);
    vec2 edge = min(relative,vec2(480.,240.)-relative);
    float weight = smoothstep(0.,4.,min(edge.x,edge.y))*smoothstep(10.,22.,zoom);
    if (weight == 0.) return h*h;
    float extra = textureLod(regional,relative/vec2(480.,240.),0.).r;
    return mix(h*h,extra*extra,weight);
}

void main() {
    waterMotion = 0.;
    if (mode == 4) {
        vec2 p = vec2(gl_VertexID == 1 ? 3. : -1.,gl_VertexID == 2 ? 3. : -1.);
        gl_Position = vec4(p,0.,1.);
        return;
    }
    ivec2 vertex = ivec2(gl_VertexID % 33, gl_VertexID / 33);
    vec2 cell = corner + vec2(vertex)*lod.x;
    vec2 uv = cell / dimensions;
    sourceUV = uv;
    float h = heightAt(cell);
    // Odd vertices start on the corresponding edge of the coarser grid.
    if (lod.y < 1.) {
        vec2 d = vec2(vertex & ivec2(1)) * vec2(lod.x,-lod.x);
        h = mix(.5 * (heightAt(cell-d)+heightAt(cell+d)),h,lod.y);
    }
    vec2 angle = (uv-.5)*span - vec2(camera.y,0.);
    vec3 n = vec3(sin(angle.x)*cos(angle.y),sin(angle.y),cos(angle.x)*cos(angle.y));
    sphere = vec3(n.x, n.y*camera.w - n.z*camera.z, n.y*camera.z + n.z*camera.w);
    float rise = h*relief.x;
    // Displace the existing mesh only where all four neighbouring cells are water.
    // Integer cycles across longitude keep swells continuous at the date line.
    if (mode != 3 && oceanStyle.x > 0. && zoom > 3. && h < .0001 && all(greaterThanEqual(cell,vec2(1.))) && all(lessThan(cell,dimensions-1.))) {
        ivec2 t = ivec2(cell-.5);
        if (texelFetch(owners,t,0).r == 65534u && texelFetch(owners,t+ivec2(1,0),0).r == 65534u &&
            texelFetch(owners,t+ivec2(0,1),0).r == 65534u && texelFetch(owners,t+ivec2(1),0).r == 65534u) {
            waterMotion = 1.;
            float swell = sin(dot(cell,vec2(.19634954,.62))-seconds*1.17);
            swell += .48*sin(dot(cell,vec2(-.49087385,.94))-seconds*1.53);
            swell += .22*sin(dot(cell,vec2(.83448555,1.6))-seconds*2.17);
            rise += oceanStyle.x*swell*min(5.,zoom*.16)*smoothstep(3.,10.,zoom);
        }
    }
    vec3 position = sphere * (camera.x + rise);
    position.y += relief.y * camera.x;
    sourcePosition = position;
    gl_Position = vec4((position.xy-origin)*vec2(2.,-2.)/viewport,-position.z/(camera.x*1.1),1.);
}
