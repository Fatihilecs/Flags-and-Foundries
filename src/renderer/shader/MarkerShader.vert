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
in vec3 position;
in vec3 color;
in vec2 badge;
uniform vec2 viewport;
out lowp vec3 tint;
out mediump vec2 delta;
flat out mediump vec3 shape;
void main() {
    // Explicit quads avoid device-dependent point-size limits at high DPI.
    delta = vec2(gl_VertexID & 1, gl_VertexID >> 1) - .5;
    vec2 size = vec2(position.z, badge.x == 0. ? position.z : badge.x);
    gl_Position = vec4(position.xy + delta * size * vec2(2.,-2.) / viewport, 0., 1.);
    tint = color;
    shape = vec3(position.z,badge);
}
