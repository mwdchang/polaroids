import * as THREE from 'three';
import { vertexShader, maskVertexShader, maskFragShader, polaroidFragShader } from './shaders.js';

const dist = (x1, y1, x2, y2) => {
  return Math.sqrt( (x1-x2)*(x1-x2) + (y1-y2)*(y1-y2)); 
};

export class Polaroid {
  constructor(element) {
    this.canvasContainer = element;
    this.camera = null;
    this.width = 1;
    this.height = 1;
    this.renderer = new THREE.WebGLRenderer({antialias: true});
    this.scene = new THREE.Scene();
    this.shaderMaterial = null;
    this.maskBuffer = null;
    this.numPolaroids = 25;
    this.threshold = 0.0;
    this.rotateSampling = true;
  }

  changeShaderUniform(key, v) {
    if (key === 'threshold') {
      this.threshold = v;
    } else if (key === 'rotateSampling') {
      this.rotateSampling = v;
    }
    if (!this.shaderMaterial) return;
    this.shaderMaterial.uniforms[key].value = v;
    this.renderFrame();
  }

  renderFrame() {
    if (!this.camera) return;
    this.renderer.render(this.scene, this.camera);
  }

  disposeScene(scene) {
    while (scene.children.length > 0) {
      const child = scene.children[0];
      scene.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    }
  }

  run(texture) {
    // Clean
    this.disposeScene(this.scene);
    if (this.maskBuffer) {
      this.maskBuffer.dispose();
      this.maskBuffer = null;
    }
  
    // Start
    this.width = texture.image.width;
    this.height = texture.image.height;
  
    this.camera = new THREE.OrthographicCamera(0 , this.width, this.height, 0, 1, 1000);
    this.camera.position.z = 100;
  
    this.renderer.setSize(this.width, this.height);
    if (!this.renderer.domElement.parentNode) {
      this.canvasContainer.appendChild(this.renderer.domElement);
    }
  
    this.maskBuffer = this.renderMaskingBuffer();
    this.combineBuffers(this.maskBuffer, texture); 
    this.renderFrame();
  }

  renderMaskingBuffer() {
    const maskScene = this.seedScene();
  
    const textureBuffer = new THREE.WebGLRenderTarget(this.width, this.height, { 
      minFilter: THREE.NearestFilter, 
      magFilter: THREE.NearestFilter,
      type: THREE.HalfFloatType,
    }); 
  
    this.renderer.setRenderTarget(textureBuffer);
    this.renderer.render(maskScene, this.camera);
    this.renderer.setRenderTarget(null);
    this.disposeScene(maskScene);
    return textureBuffer;
  }

  combineBuffers(maskBuffer, texture) {
    const width = this.width;
    const height = this.height;

    this.shaderMaterial = new THREE.ShaderMaterial( {
      uniforms: { 
        tImage: { value: texture },
        tMask: { value: maskBuffer.texture },
        width: { value: width },
        height: { value: height },
        blurSize: { value: 4 },
        threshold: { value: this.threshold },
        rotateSampling: { value: this.rotateSampling }
      },
      vertexShader: vertexShader,
      fragmentShader: polaroidFragShader,
      depthWrite: false
    });
  
    const plane = new THREE.PlaneGeometry(width, height);
    const quad = new THREE.Mesh( plane, this.shaderMaterial);
    quad.position.x = width / 2;
    quad.position.y = height / 2;
  
    this.scene.add( quad );
  }


  createPolaroid(px, py, rz, len, isFrame) {
    let mesh, geometry, material;
    let x1 = 0; 
    let y1 = 0;
    let x2 = len;
    let y2 = len + 10;
  
    if (isFrame < 1.0) {
      x1 += 4; 
      y1 += 20; 
      x2 -= 4; 
      y2 -= 6; 
    }
  
    let cx = 0.5 * this.width;
    let cy = 0.5 * this.height;
  
    let F1 = { x: x1, y: y1 };
    let F2 = { x: x2, y: y2 };
  
    const positions = new Float32Array([
      F1.x, F1.y, 2,
      F2.x, F1.y, 2,
      F2.x, F2.y, 2,
      F1.x, F2.y, 2,
    ]);
    const uvs = new Float32Array([
      0, 0,
      1, 0,
      1, 1,
      0, 1,
    ]);
    geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex([0, 1, 2, 0, 2, 3]); // counter-clockwise winding order
    geometry.computeVertexNormals();
  
    let uniforms = {
      isFrame: { value: isFrame },
      localCenter: { value: new THREE.Vector2((x1 + x2) * 0.5, (y1 + y2) * 0.5) },
      resolution: { value: new THREE.Vector2(this.width, this.height) },
    };
  
    material = new THREE.ShaderMaterial( {
      uniforms: uniforms,
      vertexShader: maskVertexShader,
      fragmentShader: maskFragShader,
      depthTest: false
    });
  
    mesh = new THREE.Mesh( geometry, material);
    mesh.position.x = cx + px;
    mesh.position.y = cy + py;
    mesh.rotation.z = rz;
    return mesh;
  }

  seedScene() {
    const maskScene = new THREE.Scene();

    const spread = [];
    const width = this.width;
    const height = this.height;

    for (let i=0; i < this.numPolaroids; i++) {
      let px, py;
  
      const rz = Math.random() * (0.75*Math.PI) - 0.75/2.0*Math.PI;
      const len = Math.random() * 75 + 0.15*this.width;

      let attempts = 0;
      while (attempts < 500) {
        attempts++;
        px = Math.random() * width - 0.5 * width;
        py = Math.random() * height - 0.5 * height;
    
        var tooClose = false;
        for (var j=0; j < spread.length; j++) {
          if (dist(spread[j].x, spread[j].y, px, py) < 50.0) {
            tooClose = true;
            break;
          }
        }
        if (tooClose === false) break;
      }
    
      spread.push({
        x: px,
        y: py
      });
      
      // FIXME: render order problem
      maskScene.add(this.createPolaroid(px, py, rz, len, 1.0));
      if (Math.random() > 0.5) {
        maskScene.add(this.createPolaroid(px, py, rz, len, 0.9));
      } else {
        maskScene.add(this.createPolaroid(px, py, rz, len, 0.8));
      }
    }
    return maskScene;
  }
}
