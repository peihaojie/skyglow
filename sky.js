// Paint a deterministic sunset landscape once. All positions are normalized.
(() => {
  const canvas = document.querySelector("#sky");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width = 1080, h = canvas.height = 300;
  function hash(x,y) {
    const v = Math.sin(x*127.1 + y*311.7)*43758.5453;
    return v-Math.floor(v);
  }
  function noise(x,y) {
    const i=Math.floor(x), j=Math.floor(y);
    let u=x-i, v=y-j;
    u=u*u*(3-2*u); v=v*v*(3-2*v);
    return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v;
  }
  const stops=[[62,72,108],[160,114,142],[241,151,132],[255,204,144]];
  const img=ctx.createImageData(w,h);
  for(let j=0;j<h;j++) for(let i=0;i<w;i++) {
    const x=i/w,y=j/h,k=Math.min(2,Math.floor(y*3)),t=y*3-k;
    const ripple=noise(x*7,y*11);
    const cloud=noise(x*5+3,y*17+ripple*2)*0.52+noise(x*16,y*42)*0.32+noise(x*50,y*93)*0.16;
    const density=Math.min(1,Math.max(0,(cloud-.45)*4))*(1-y*.75);
    const glow=Math.exp(-((x-.75)**2*18+(y-.73)**2*10));
    const disk=Math.min(1,Math.max(0,(.052-Math.hypot((x-.75)*w/h,y-.73))*200));
    for(let c=0;c<3;c++) {
      const base=stops[k][c]*(1-t)+stops[k+1][c]*t;
      const tint=[246,155,146][c]-Math.max(0,cloud-.55)*200;
      const sky=(base*(1-density)+tint*density)+[34,26,3][c]*glow;
      img.data[(j*w+i)*4+c]=sky*(1-disk)+[255,232,175][c]*disk;
    }
    img.data[(j*w+i)*4+3]=255;
  }
  ctx.putImageData(img,0,0);
  ["#8d7580","#665e70","#384653"].forEach((color,layer)=>{
    ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(0,h);
    for(let i=0;i<=w;i+=2) {
      const x=i/w;
      const ridge=.85+layer*.073-.14*noise(x*6,layer+16)-.04*noise(x*24,layer+3)-.009*noise(x*110,layer+9);
      ctx.lineTo(i,ridge*h);
    }
    ctx.lineTo(w,h);ctx.fill();
  });
})();
