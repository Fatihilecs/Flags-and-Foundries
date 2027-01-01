#version 300 es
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
