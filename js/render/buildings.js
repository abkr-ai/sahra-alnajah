  function drawIcon(kind, cx, cy) {
    ctx.save();
    switch (kind) {
      case 'home':
        ctx.fillStyle = '#6d4c41';
        ctx.fillRect(cx - 18, cy - 12, 36, 24);
        ctx.fillStyle = '#3e2723';
        ctx.beginPath();
        ctx.moveTo(cx - 22, cy - 12);
        ctx.lineTo(cx, cy - 26);
        ctx.lineTo(cx + 22, cy - 12);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffe082';
        ctx.fillRect(cx - 6, cy - 4, 12, 14);
        break;
      case 'market':
        ctx.fillStyle = '#ffb74d';
        ctx.fillRect(cx - 20, cy - 10, 40, 20);
        ctx.fillStyle = '#e65100';
        for (let i = 0; i < 4; i++) ctx.fillRect(cx - 20 + i * 10, cy - 12, 6, 4);
        ctx.fillStyle = '#fff8e1';
        ctx.fillRect(cx - 16, cy - 4, 8, 8);
        ctx.fillRect(cx + 6, cy - 4, 8, 8);
        break;
      case 'well':
        ctx.fillStyle = '#8d6e63';
        ctx.beginPath();
        ctx.arc(cx, cy, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#29b6f6';
        ctx.beginPath();
        ctx.arc(cx, cy, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4e342e';
        ctx.fillRect(cx - 3, cy - 24, 6, 14);
        ctx.fillRect(cx - 12, cy - 24, 24, 4);
        break;
      case 'farm':
        ctx.fillStyle = '#558b2f';
        ctx.fillRect(cx - 24, cy - 14, 48, 28);
        ctx.fillStyle = '#33691e';
        for (let r = 0; r < 3; r++) ctx.fillRect(cx - 22, cy - 10 + r * 9, 44, 3);
        ctx.fillStyle = '#ffca28';
        for (let r = 0; r < 3; r++) ctx.fillRect(cx - 18 + (r % 2) * 6, cy - 8 + r * 9, 4, 4);
        break;
      case 'store':
        ctx.fillStyle = '#795548';
        ctx.fillRect(cx - 18, cy - 14, 36, 28);
        ctx.fillStyle = '#4e342e';
        ctx.fillRect(cx - 18, cy - 14, 36, 5);
        ctx.fillStyle = '#ffcc80';
        ctx.fillRect(cx - 12, cy - 4, 10, 10);
        ctx.fillRect(cx + 2, cy - 4, 10, 10);
        break;
      case 'workshop':
        ctx.fillStyle = '#455a64';
        ctx.fillRect(cx - 20, cy - 12, 40, 24);
        ctx.fillStyle = '#263238';
        ctx.fillRect(cx - 6, cy - 16, 12, 8);
        ctx.fillStyle = '#ff7043';
        ctx.beginPath();
        ctx.arc(cx - 10, cy + 2, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cfd8dc';
        ctx.fillRect(cx + 6, cy - 2, 10, 4);
        break;
      case 'gathering':
        ctx.fillStyle = '#bcaaa4';
        ctx.beginPath();
        ctx.arc(cx, cy, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8d6e63';
        ctx.beginPath();
        ctx.arc(cx, cy, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffcc80';
        ctx.beginPath();
        ctx.arc(cx, cy, 6, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'oasis':
        ctx.strokeStyle = '#29b6f6';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx - 14, cy + 6);
        ctx.quadraticCurveTo(cx, cy - 8, cx + 14, cy + 6);
        ctx.stroke();
        ctx.fillStyle = '#33691e';
        ctx.fillRect(cx - 2, cy - 18, 4, 18);
        ctx.beginPath();
        ctx.arc(cx - 8, cy - 18, 8, 0, Math.PI * 2);
        ctx.arc(cx + 8, cy - 18, 8, 0, Math.PI * 2);
        ctx.fill();
        break;
    }
    ctx.restore();
  }


  function drawBuilt(f,x,y){
    const px=(xx,yy,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x+xx,y+yy,w,h);};
    px(4,46,56,13,'#ad8959');
    if(f.kind==='market'){
      px(7,46,50,7,'#805431');px(8,27,5,22,'#855a39');px(51,27,5,22,'#855a39');
      px(6,34,52,11,'#a9683f');px(10,38,44,4,'#6c432b');
      px(10,12,44,16,'#ac5436');px(6,17,52,14,'#c57148');
      for(let i=0;i<5;i++)px(7+i*10,18,5,14,'#f2cc89');
      px(16,34,7,4,'#dbad57');px(25,33,6,5,'#9b7f44');px(41,34,7,4,'#dd9952');
    }else{
      const workshop=f.kind==='workshop';
      px(8,23,48,31,'#b98454');px(11,26,42,24,'#ddad72');
      px(5,15,54,13,workshop?'#3f635d':'#7d5039');px(9,14,46,5,workshop?'#739184':'#a46b4a');
      px(22,31,18,23,'#624431');px(26,33,10,21,'#80563a');
      if(workshop){px(44,12,6,10,'#434949');px(41,10,12,4,'#5e635f');px(43,37,11,4,'#404b4b');px(45,41,5,4,'#404b4b');}
      else{px(11,41,12,12,'#9e6341');px(12,43,10,2,'#f0c78a');px(43,40,10,13,'#936040');px(44,43,8,2,'#ebbd7c');}
    }
  }
  function drawFacility(tx,ty,sx,sy){
    const f=VILLAGE_FACILITIES.at(tx,ty),ent=VILLAGE_FACILITIES.entrance(tx,ty);
    if(!f&&!ent)return false;
    if(f){
      if(!drawAtlasCell(f.kind==='farm'?3:27,sx,sy,TILE_SIZE,TILE_SIZE))drawSandBase(sx,sy);
      if(f.kind==='home'){
        const art=f.id==='home-salem'||f.id==='home-adel'?15:14;
        if(drawAtlasCell(art,sx+2,sy+2,TILE_SIZE-4,TILE_SIZE-4))return true;
      }
      if(f.kind==='market'||f.kind==='store'||f.kind==='workshop')drawBuilt(f,Math.round(sx),Math.round(sy));
      else drawIcon(f.kind,sx+TILE_SIZE/2,sy+TILE_SIZE/2);
    }else{
      const base=getBaseTileType(tx,ty);
      if(!drawArtTile(base,tx,ty,sx,sy)){
        if(base===2){ctx.fillStyle='#8b7355';ctx.fillRect(sx,sy,TILE_SIZE,TILE_SIZE);}
        else drawSandBase(sx,sy);
      }
      if(ent.sourceOnly){
        // Keep oasis ground and collision intact under the bank marker.
        ctx.fillStyle='#ccf5fa';ctx.fillRect(sx+43,sy+44,8,3);
        ctx.fillStyle='#2084a7';ctx.fillRect(sx+44,sy+40,6,5);
      }else{
        const side=ent.footprint.find(p=>Math.abs(p[0]-tx)+Math.abs(p[1]-ty)===1);
        if(side){
          const dx=side[0]-tx,dy=side[1]-ty;
          const x=Math.round(sx+32+dx*25),y=Math.round(sy+32+dy*25);
          ctx.fillStyle='#a07548';ctx.fillRect(x-(dx?4:11),y-(dy?3:10),dx?8:22,dy?6:20);
          ctx.fillStyle='#dfba84';ctx.fillRect(x-(dx?2:9),y-(dy?2:8),dx?4:18,dy?4:16);
        }
      }
    }
    return true;
  }
