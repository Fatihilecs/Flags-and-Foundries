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
in vec3 view;
in vec2 local;
flat in int material;
flat in vec4 paint;
uniform float shadow;
out vec4 outColor;

void main() {
    vec3 n = normalize(cross(dFdy(view),dFdx(view)));
    if (shadow > .5) {
        outColor = vec4(.025,.047,.066,.37);
        return;
    }
    if (material >= 10 && material <= 12) {
        float foam = .67 + .22 * sin(4.1 * local.x + 1.7 * sin(local.y * 10.) + paint.w * 8.);
        float fade = smoothstep(-13.,-4.,local.x);
        if (material == 12) outColor = vec4(.015,.05,.07,.54);
        else outColor = vec4(.74,.95,1.,foam*fade*(material==10 ? .58 : .83));
        return;
    }
    if(n.z < 0.) n = -n;
    vec3 albedo = vec3(.105,.155,.19);
    if(material == 1) albedo = vec3(.48,.54,.54);
    if(material == 2) albedo = vec3(.93,.92,.83);
    if(material == 3) albedo = paint.rgb;
    if(material == 4) albedo = vec3(.78,.33,.18);
    if(material == 5) albedo = vec3(.28,.49,.57);
    if(material == 6) albedo = vec3(.9,.67,.32);
    if(material == 8) albedo = vec3(.28,.35,.42);
    if(material == 7 || material == 15) albedo = vec3(.24,.32,.19);
    if(material == 13) albedo = vec3(.79,.72,.59);
    if(material == 14) albedo = vec3(.34,.36,.35);
    vec3 light = normalize(vec3(-.56,-.75,1.));
    float spec = pow(max(0.,dot(n,normalize(light+vec3(0.,0.,1.)))),24.);
    vec3 lit = albedo * (vec3(.46,.51,.58) + vec3(.78,.73,.64)*max(0.,dot(n,light)));
    if(material == 5) {
        float pane = fract((local.x+local.y)*3.);
        lit = mix(lit,vec3(.96,.73,.36),step(.77,pane));
        lit += .32*spec;
    }
    if(material <= 2) lit += .15*spec;
    outColor = vec4(lit,1.);
}
