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
precision mediump float;
in lowp vec3 tint;
in mediump vec2 delta;
flat in vec3 shape;
out vec4 outColor;
void main() {
    if (shape.y == 0.) {
        float radius = length(delta);
        vec3 fill = mix(tint, tint * .28, smoothstep(.23,.34,radius));
        outColor = vec4(mix(fill, vec3(1.), shape.z * smoothstep(.29,.36,radius)), 1. - smoothstep(.40,.5,radius));
        return;
    }
    vec2 p = delta * shape.xy;
    vec2 d = abs(p) - .5*shape.xy + vec2(4.5);
    float dist = length(max(d,0.)) + min(max(d.x,d.y),0.) - 3.;
    vec3 rim = mix(tint, vec3(1.,.91,.64),shape.z);
    vec3 plate = vec3(.048,.066,.083)+tint*(.11-.09*delta.y);
    vec3 fill = mix(plate,rim,smoothstep(-2.1,-1.2,dist));
    fill = mix(fill,tint,1.-smoothstep(4.,5.,p.y+shape.y*.5));
    fill = mix(fill,vec3(.04),smoothstep(-1.,0.,dist));
    outColor = vec4(fill,(.88+.1*shape.z)*(1.-smoothstep(0.,1.,dist)));
}
