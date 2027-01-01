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

in highp vec2 texture_pos;
uniform mediump isampler2D dist_data;
uniform mediump int min;
uniform mediump int max;
uniform mediump float gradient;
uniform lowp vec4 color;
out lowp vec4 outColor;

void main() {
    mediump int dist = texture(dist_data, texture_pos).r;
    if (dist >= min && dist < max) {
        outColor = vec4(color.rgb, color.a * gradient * float(dist - min) + (gradient > 0. ? 0. : 1.));
    } else discard;
}