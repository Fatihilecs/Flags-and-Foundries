#version 300 es
precision highp float;
in vec4 part;
uniform vec2 viewport;
in vec4 placement;
in vec4 tint;
flat out vec4 paint;
in vec4 surface;
uniform float shadow;
in vec4 attitude;
out vec3 view;
out vec2 local;
flat out int material;

void main() {
    paint = tint;
    material = int(part.w);
    local = part.xy;
    vec3 p = part.xyz;
    p.z *= surface.z;
    if(material < 10) {
        p.yz = mat2(cos(attitude.z),sin(attitude.z),-sin(attitude.z),cos(attitude.z))*p.yz;
        p.z += attitude.w * (1. + .12 * p.x);
    }
    vec2 dir = attitude.xy;
    vec2 xy = mat2(dir.x,dir.y,-dir.y,dir.x)*p.xy;
    if (shadow > .5) {
        xy += p.z * vec2(.61,.43);
        p.z = 0.;
    }
    // Moored vessels cast a shadow without a travelling wake.
    if (surface.w < .5 && (material == 10 || material == 11)) xy = vec2(0.);
    float c = placement.w;
    float s = sqrt(1.-c*c);
    view = vec3(xy.x,xy.y*c-p.z*s,xy.y*s+p.z*c);
    gl_Position = vec4((placement.xy + view.xy * placement.z) * vec2(2.,-2.) / viewport, -(surface.x + (shadow > .5 ? .67 : 1.1 + placement.z*.11) + view.z*placement.z)*surface.y, 1.);
}
