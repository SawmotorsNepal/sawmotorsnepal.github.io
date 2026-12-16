// Blueprint / X-ray scan — vertex body (injected after <project_vertex>).
// `transformed` already went through the pivot palette.
vBpWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
