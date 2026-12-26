/* Material classifier that runs in the browser.
   Backbone: MobileNetV2 with ImageNet weights (d-li14/mobilenetv2.pytorch, Apache 2.0), stored as 8-bit weights.
   Head: 6-class logistic regression trained on TrashNet and RealWaste. Wood is not included.
   Marawan's model can replace this file: keep `classify(img)` returning the same shape. */
const Classifier=(()=>{
  let net,loading;
  const script=s=>new Promise((ok,no)=>{const e=document.createElement('script');e.src=s;e.onload=ok;e.onerror=()=>no(Error('Could not load '+s));document.head.append(e)});
  const load=()=>loading??=(async()=>{
    await Promise.all([script('tf.min.js'),script('model.js')]);await tf.ready();
    const M=window.UPCYCLE_MODEL,bin=Uint8Array.from(atob(M.data),c=>c.charCodeAt(0)).buffer;
    const layers=M.layers.map(l=>{
      const len=l.h.reduce((a,b)=>a*b),q=new Int8Array(bin,l.o,len),sc=new Float32Array(bin,l.so,l.n),w=new Float32Array(len);
      if(l.k==='conv')for(let i=0;i<len;i++)w[i]=q[i]*sc[i%l.n];          // H W in out
      else for(let i=0;i<len;i++)w[i]=q[i]*sc[i%l.n];                      // H W channel 1
      return{...l,w:tf.tensor4d(w,l.h),b:tf.tensor1d(new Float32Array(bin,l.so+4*l.n,l.n))}});
    const K=M.classes.length,W=tf.tensor2d(new Float32Array(bin,l0(M),K*1280),[K,1280]),b=tf.tensor1d(new Float32Array(bin,l0(M)+4*K*1280,K));
    net={layers,W,b,classes:M.classes};
  })().catch(e=>{loading=null;throw e});
  const l0=M=>{const l=M.layers.at(-1);return l.so+8*l.n};
  const forward=px=>tf.tidy(()=>{
    let x=tf.browser.fromPixels(px).toFloat().div(255).sub([.485,.456,.406]).div([.229,.224,.225]).expandDims(0),skip;
    for(const l of net.layers){
      if(l.st)skip=x;
      x=(l.k==='conv'?tf.conv2d(x,l.w,l.s,l.p):tf.depthwiseConv2d(x,l.w,l.s,l.p)).add(l.b);
      if(l.a)x=tf.clipByValue(x,0,6);
      if(l.ad)x=x.add(skip);
    }
    return tf.softmax(tf.matMul(x.mean([1,2]),net.W,false,true).add(net.b)).as1D();
  });
  /* square centre crop, 224 x 224, halving in steps so the shrink stays smooth */
  const crop=img=>{let s=Math.min(img.naturalWidth,img.naturalHeight),x=(img.naturalWidth-s)/2,y=(img.naturalHeight-s)/2,src=img;
    for(;;){const n=s>448?Math.round(s/2):224,c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(src,x,y,s,s,0,0,n,n);if(n===224)return c;src=c;s=n;x=y=0}};
  /* photo quality: sharpness is the variance of the Laplacian. Limits were set on the test photos. */
  const quality=c=>{const n=224,d=c.getContext('2d').getImageData(0,0,n,n).data,g=new Float32Array(n*n);let m=0;
    for(let i=0;i<n*n;i++)m+=g[i]=.299*d[4*i]+.587*d[4*i+1]+.114*d[4*i+2];m/=n*n;
    let s=0,s2=0,k=0;for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){const i=y*n+x,v=g[i-1]+g[i+1]+g[i-n]+g[i+n]-4*g[i];s+=v;s2+=v*v;k++}
    const sharp=s2/k-(s/k)**2;return{sharp,light:m,ok:sharp>=8&&m>=30,why:m<30?'dark':'blurry'}};
  const classify=async img=>{const c=crop(img),q=quality(c);if(!q.ok)return{quality:q,results:[]};
    await load();const t=performance.now(),out=forward(c),p=await out.data();out.dispose();
    return{quality:q,ms:Math.round(performance.now()-t),results:[...p].map((v,i)=>({material:net.classes[i],p:v})).sort((a,b)=>b.p-a.p)}};
  return{load,classify,MIN:.6};
})();
