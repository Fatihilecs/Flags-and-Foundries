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
uniform highp sampler2D noiseMap;
uniform vec2 viewport;
uniform vec4 camera;
uniform float seconds;
uniform float opacity;
out vec4 outColor;

// Two air currents advect different frequency bands of a periodic field.
float density(vec2 p) {
    vec2 drift = vec2(-.016,.0018) * seconds + vec2(.048*sin(p.y*2.+seconds*.078),0.);
    vec2 wind = texture(noiseMap,p * .5 + drift*.38).rg - .5;
    p += wind * vec2(.16,.052);
    vec2 weather = texture(noiseMap,p+drift).rg;
    vec2 wisps = texture(noiseMap,p*vec2(3.,4.)+drift*3.55).rg;
    return smoothstep(.538,.807,weather.r*.69 + weather.g*.11 + wisps.r*.13 + wisps.g*.07);
}

void main() {
    vec2 q = (gl_FragCoord.xy - viewport*.5) * vec2(1.,-1.) / (camera.x + min(10.,camera.x*.029));
    float z2 = 1.-dot(q,q);
    if (z2 <= 0.) discard;
    float z = sqrt(z2);
    vec2 yz = mat2(camera.w,-camera.z,camera.z,camera.w) * vec2(q.y,z);
    float latitude = asin(clamp(yz.x,-1.,1.));
    float longitude = atan(q.x,yz.y) + camera.y;
    vec2 p = vec2(longitude * .63661977, latitude * 1.36);
    p.y += .093 * sin(longitude * 4. + latitude * 3. + seconds * .077);
    float cloud = density(p);
    float shadow = density(p-vec2(.014,.023));
    float fade = opacity * smoothstep(.04,.33,z) * smoothstep(.01,.25,cos(latitude));
    float shade = max(0.,shadow-cloud) * .29;
    vec3 light = mix(vec3(.65,.74,.8), vec3(1.), clamp(.6+cloud-shadow*.59,0.,1.));
    float alpha = cloud+shade;
    outColor = vec4(light * cloud / max(.001,alpha),alpha*fade);
}
