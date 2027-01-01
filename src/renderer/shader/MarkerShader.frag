#version 300 es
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
