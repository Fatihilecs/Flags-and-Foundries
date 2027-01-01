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

in vec2 gradient;
in vec4 point; // radial elevation, tile UV, broad terrain class
uniform vec4 camera;
uniform vec2 span;
uniform vec2 viewport;
uniform vec2 relief;
uniform vec2 origin;

out vec2 uv;
out vec3 sphere;
out vec3 smoothNormal;
out vec3 position;
out vec2 altitude;

void main() {
    uv = point.yz;
    vec2 angle = (uv - .5) * span - vec2(camera.y, 0.);
    vec3 n = vec3(sin(angle.x)*cos(angle.y), sin(angle.y), cos(angle.x)*cos(angle.y));
    sphere = vec3(n.x, n.y*camera.w - n.z*camera.z, n.y*camera.z + n.z*camera.w);
    vec3 east = vec3(cos(angle.x),sin(angle.x)*camera.z,-sin(angle.x)*camera.w);
    vec3 south = cross(sphere,east);
    smoothNormal = normalize(sphere - east * gradient.x / (span.x * max(.28,cos(angle.y))) - south * gradient.y / span.y);
    float elevation = point.x * relief.x;
    position = sphere * (camera.x + elevation);
    position.y += relief.y * camera.x;
    altitude = vec2(point.x * 50., point.w);
    gl_Position = vec4((position.xy - origin) * vec2(2.,-2.) / viewport, -position.z / (camera.x * 1.1), 1.);
}
