// Injected after <opaque_fragment>: post-processes the fully lit PBR colour.
gl_FragColor = blueprint(gl_FragColor, normal, vViewPosition);
