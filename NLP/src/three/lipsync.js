export function createLipSync(model) {
    const morphs = [];
    let jaw = null;
    let head = null;
    const mouthNames = ['jawopen', 'mouthopen', 'viseme_aa', 'aa'];
  
    model.traverse((o) => {
      if (o.isMesh && o.morphTargetDictionary) {
        for (const [name, idx] of Object.entries(o.morphTargetDictionary)) {
          if (mouthNames.includes(name.toLowerCase())) morphs.push({ mesh: o, idx });
        }
      }
      if (o.isBone) {
        const n = o.name.toLowerCase();
        if (n.includes('jaw')) jaw = o;
        if (n.endsWith('head')) head = o;
      }
    });
  
    const mode = morphs.length ? 'mouth blend shape' : jaw ? 'jaw bone' : head ? 'head nod' : 'none';
    console.log('Lip sync mode:', mode);
  
    // Call this AFTER mixer.update() each frame.
    return {
      update(level) {
        if (morphs.length) {
          morphs.forEach(({ mesh, idx }) => { mesh.morphTargetInfluences[idx] = level; });
        } else if (jaw) {
          jaw.rotation.x += level * 0.3;
        } else if (head) {
          head.rotation.x += level * 0.06;
        }
      },
    };
  }