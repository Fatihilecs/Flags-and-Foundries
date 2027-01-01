#version 300 es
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
