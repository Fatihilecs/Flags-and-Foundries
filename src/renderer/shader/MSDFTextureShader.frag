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

in mediump vec2 texture_pos;
in lowp float texture_blur;
uniform lowp sampler2D texture_data;
out lowp vec4 outColor;

void main() {
    lowp vec4 data = texture(texture_data, texture_pos);
    lowp float median = max(min(data.r, data.g), min(max(data.r, data.g), data.b));
    lowp float opacity = smoothstep(min(.28, .3 - texture_blur * .3), max(.32, .3 + texture_blur * .25), median);
    outColor = vec4(.99, .97, .91, opacity);
}