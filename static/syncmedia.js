
class Timestamp{
	time = -1;
	element = undefined;
   spans = [];
	constructor(time,element,spans){ this.time=time; this.element=element; this.spans=spans; }
}

function nextNode(n){
   /* don't descend into
      - span: would return the plain text element inside;
      - headings (have spans inside, but we don't want to highlight those)
   */
   const noDescend=new Set(['SPAN','H1','H2','H3','H4','H5','H6']);
   if(n.firstChild && !(n.nodeType===Node.ELEMENT_NODE && noDescend.has(n.tagName))) { return n.firstChild; }
   while(n){
      if(n.nextSibling) return n.nextSibling;
      n=n.parentNode;
   };
   return null;
}

const PLAYERJS_LIB='https://assets.mediadelivery.net/playerjs/playerjs-latest.min.js';
let playerjsLib=undefined;
function loadPlayerjs(){
   playerjsLib??=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=PLAYERJS_LIB;
      script.onload=()=>resolve(window.playerjs);
      script.onerror=()=>reject(new Error(`Unable to load ${PLAYERJS_LIB}`));
      document.head.appendChild(script);
   });
   return playerjsLib;
}

/* Embedded (cross-origin iframe) video speaking the player.js protocol. Its getters are
   asynchronous, so the state is mirrored here from events. Commands only work after `ready`. */
class PlayerjsPlayer{
   paused=true;
   currentTime=0;
   ready=false;
   pendingSeek=undefined; // timestamp clicked before the player was ready
   constructor(playerjs,div,uri,{onplay,onpause}){
      const url=new URL(uri,document.baseURI);
      url.searchParams.set('autoplay','false');
      const iframe=document.createElement('iframe');
      iframe.src=url.href;
      iframe.allow='autoplay; fullscreen; picture-in-picture; encrypted-media';
      iframe.allowFullscreen=true;
      iframe.referrerPolicy='strict-origin-when-cross-origin';
      iframe.title='Video player';
      div.appendChild(iframe);
      this.player=new playerjs.Player(iframe);
      this.player.on('ready',()=>{
         this.ready=true;
         this.player.on('play',()=>{ this.paused=false; onplay(); });
         this.player.on('pause',()=>{ this.paused=true; onpause(); });
         this.player.on('ended',()=>{ this.paused=true; onpause(); });
         this.player.on('timeupdate',(data)=>{ this.currentTime=data.seconds; });
         if(this.pendingSeek!==undefined) this.playFrom(this.pendingSeek);
      });
   }
   playFrom(seconds){
      this.currentTime=seconds;
      if(!this.ready){ this.pendingSeek=seconds; return; }
      this.pendingSeek=undefined;
      this.player.setCurrentTime(seconds);
      this.player.play();
   }
   pause(){
      this.pendingSeek=undefined;
      if(this.ready) this.player.pause();
   }
}

class SyncMedia {
	/* class for a single syncmedia (media URL) */
	div = undefined;
	player = undefined;
	mediaType = undefined;
	tag = undefined;
	timestamps = new Array();

	static instances=Array();

	constructor(){}

	static async make(div){
		let ret = new SyncMedia();
		ret.div = div;
		ret.mediaType = div.getAttribute('data-provider') ?? SyncMedia.getMediaType(div.getAttribute('data-uri'));
		ret.tag = SyncMedia.getSyncmediaTag(div);
		console.log('Making new player for ',ret.mediaType,ret.tag)
		ret.player = await ret.makePlayer(div);
		// console.warn(ret.player);
		ret.processTimestamps();
		return ret;
	}
	static getSyncmediaTag(e){
		let sp=Array.from(e.classList).filter(function(c){return c.startsWith('syncmedia-player-no-');});
		console.assert(sp.length==1);
		return sp[0];
	}

	static getMediaType(uri){
		//const url=new URL(uri); // this fails with "../dir/file.opus" (invalid URL)
		//const p=url.pathname;
		const p=uri.split('#')[0].split('?')[0];
		if(p.startsWith('https://iframe.mediadelivery.net/')) return 'playerjs';
		if(p.endsWith('.mp3') || p.endsWith('.m4a') || p.endsWith('.opus') || p.endsWith('.webm') || p.endsWith('.ogg') || p.endsWith('.wav') || p.endsWith('.flac')) return 'wavesurfer';
         //'audio';
		return 'vidstack';
		// console.log(`getMediaType(${uri})`);
		// if(uri.startsWith("https://youtube.com/") || uri.startsWith("https://www.youtube.com/") || uri.startsWith("https://youtu.be/")) return "vidstack";
		// if(uri.startsWith("https://player.vimeo.com/")) return "vimeo";
		// else return "audio";
	}

	processTimestamps(){
		/* arm timestamp hyperlinks */
		for(let a of Array.from(document.querySelectorAll(`a.reference.external.syncmedia.${this.tag}`))){
			const url=new URL(a.href);
			let match=url.hash.match('#t=([0-9]+)$')
			if(!match){
				console.debug('Non-audio tagged hyperlink?',a.href);
				continue;
			}
			console.assert(this.mediaType==='audio' || this.div.hasAttribute('data-provider') || SyncMedia.getMediaType(a.href)==this.mediaType);
			/* arm the timestamp */
			a.addEventListener("click", async(ev) => this.timestampClicked(ev));
         let spans=[];
         const container=document.getElementsByTagName('article')[0]
         /* find all spans to be highlighted for this timestamp */
         if(true){
            let node=nextNode(a);
            while(node=nextNode(node)){
               // outside of the main article, don't go any further
               if(container && !container.contains(node)) break;
               if(node.nodeType===Node.TEXT_NODE){
                  // convert plain text to span
                  if(node.nodeValue.trim()=='') continue;
                  let span=document.createElement("span");
                  span.textContent=node.nodeValue;
                  node.replaceWith(span);
                  node=span;
               }
               if(node.nodeType==Node.ELEMENT_NODE){
                  // at the next sync point, or next syncmedia player
                  if(node.classList.contains('syncmedia-player') || node.classList.contains('syncmedia')) break;
                  // skip anything which is not <span>
                  if(node.tagName!='SPAN') continue;
               } else continue;
               console.assert(node.nodeType===Node.ELEMENT_NODE);
               // console.log(node);
               // node.classList.add(`syncmedia-span-${this.timestamps.length%2}`);
               spans.push(node);
            }
         };
         // console.log(match[1],a,spans);
         this.timestamps.push(new Timestamp(parseInt(match[1]),a,spans));
		}
      /* there is no next timestamp to stop at for the last one: don't go past its paragraph */
      const last=this.timestamps.at(-1);
      if(last) last.spans=last.spans.filter((span)=>last.element.parentElement.contains(span));
	}

   /* common callbacks for audio */
	pauseOthers() {
      for(let sm of SyncMedia.instances){
         if(sm!=this){ sm.pause(); }
      }
   }
	audioOnplay(div) {
      this.pauseOthers();
      if(div.getAttribute("data-show")===null) div.style.display="block";
      div.classList.add("sticky-top"); div.classList.add("sticky-bottom"); div.classList.add("syncmedia-player-playing"); div.style.zIndex="2000";
   };
   audioOnpause(div) {
      if(div.getAttribute("data-show")===null) div.style.display="none";
      div.classList.remove("sticky-top"); div.classList.remove("sticky-bottom"); div.classList.remove("syncmedia-player-playing"); div.style.zIndex="";
   };


	async makePlayer(div){
		/* TODO: hide player only when :show: was not given in the source (must be passed via an extra class) */
		// div.style.display="none";
		console.log(`Creating player of type ${this.mediaType}.`);
      const uri=this.div.getAttribute('data-uri');
		switch(this.mediaType){
			case "audio": {
				let pl=document.createElement('audio');
				pl.controls=true;
				pl.autoplay=false;
				pl.style='width: 100%;';
				// no crossorigin attribute: playback then works without CORS headers
				pl.src=uri; // the browser detects the format
				div.appendChild(pl);
				pl.currentTime=Number.parseInt(div.getAttribute("data-offset")??"0")??0;
				pl.onplay = () => this.audioOnplay(div);
				pl.onpause = () => this.audioOnpause(div);
				return pl;
			}
         case "wavesurfer": {
            /* WaveSurfer reads the file from JavaScript, which other sites must allow (CORS);
               if they don't, a plain <audio> element can still play it, only without waveform */
            let etag;
            try{ etag=(await fetch(uri,{method:'HEAD',cache:'no-cache'})).headers.get('ETag'); }
            catch(err){
               console.warn(`Cannot fetch ${uri}, using <audio> without waveform:`,err);
               this.mediaType='audio';
               return this.makePlayer(div);
            }
            const WaveSurfer=(await import('https://unpkg.com/wavesurfer.js@7.12.12/dist/wavesurfer.esm.js')).default;
            const Hover=(await import('https://unpkg.com/wavesurfer.js@7.12.12/dist/plugins/hover.esm.js')).default;
            const hover=Hover.create({labelColor:'#ff8888',labelBackground:'#333333bb',labelPreferLeft:true,labelSize:'1rem'});
            const cached=JSON.parse(localStorage.getItem('peaks:'+uri)||'null');
            //if(cached && cached.etag==etag){ console.log('Re-using stored peaks!',cached.peaks); }
            const pl=WaveSurfer.create({container:this.div,url:uri,dragToSeek:true,mediaControls:true,crossOrigin:'anonymous',height:30,plugins:[hover]
               ,...(cached?.etag===etag && {peaks:cached.peaks,duration:cached.duration})
            });
            if(cached?.etag!==etag) pl.once('decode',duration => {localStorage.setItem('peaks:'+uri,JSON.stringify({etag,peaks:pl.exportPeaks(),duration})); });
            pl.on('play',()=>this.audioOnplay(div));
            pl.on('pause',()=>this.audioOnpause(div));
            pl.on('dblclick',()=>pl.play());
            pl.on('click',()=>pl.play());
            return pl;
         }
			case "vidstack": {
            const vidstack=await import('https://cdn.vidstack.io/player.core');
            // import { VidstackPlayer, VidstackPlayerLayout } from ;
				this.div.setAttribute("id",this.tag);
				// let pl=await VidstackPlayer.create({target:this.div,src:div.getAttribute('data-uri'),layout: new VidstackPlayerLayout({})});
				let pl=await vidstack.VidstackPlayer.create({target:this.div,src:div.getAttribute('data-uri'),layout: new vidstack.VidstackPlayerLayout({})});
				// avoid automatic fullscreen on mobile: https://github.com/vidstack/player/issues/1504
				// does not work with Fennec (android) anyway...
				pl.setAttribute('playsinline','');
				pl.setAttribute('webkit-playsinline','');
            pl.onplay = () => { this.pauseOthers(); div.classList.add("sticky-top"); div.classList.add("syncmedia-player-playing"); div.style.zIndex="2000"; };
            pl.onpause = function(){ div.classList.add("sticky-top"); div.classList.remove("syncmedia-player-playing"); div.style.zIndex=""; };
				div.style.display="block"; div.style.position="sticky"; div.classList.add("sticky-top"); div.style.zIndex=2000;
				return pl;
			}
			case "playerjs": {
				const playerjs=await loadPlayerjs();
				// don't wait for `ready`: a blocked video must not stall the other players
				const pl=new PlayerjsPlayer(playerjs,div,uri,{
					onplay: () => { this.pauseOthers(); div.classList.add("syncmedia-player-playing"); },
					onpause: () => { div.classList.remove("syncmedia-player-playing"); },
				});
				div.style.display="block"; div.style.position="sticky"; div.classList.add("sticky-top"); div.style.zIndex=2000;
				return pl;
			}
			default:
				console.error('Undefined mediaType (should be one of: audio, wavesurfer, vidstack, playerjs)',this.mediaType);
				return undefined;
		};
	}
	async timestampClicked(ev){
		ev.preventDefault();
		// setting the href with #t=... does not set time in itself, do it explicitly here:
		let tt=ev.srcElement.href.split('#')[1].split('=')[1].split(',');
		let tNew=Number(tt[0]);

		let pl = this.player;
		switch(this.mediaType){
			case "audio":
				// console.warn(ev.srcElement.href,tt);
				pl.pause();
				// pause all other player as well
				for(let sm of SyncMedia.instances) sm.pause();
				pl.currentTime=tNew;
				console.debug('Seeking to:',tNew,pl.currentTime);
				pl.play();
				break;
         case "wavesurfer":
            pl.pause(); for(let sm of SyncMedia.instances) sm.pause(); pl.setTime(tNew); pl.play(); break;
			case "vidstack":
				pl.currentTime=tNew;
				pl.paused=false;
				break;
			case "playerjs":
				for(let sm of SyncMedia.instances) if(sm!=this) sm.pause();
				pl.playFrom(tNew);
				break;
			default:
				console.error("mediaType not one of 'audio','vidstack'?",this.mediaType);
		};
		Emphasis.instance?.emphasize(); // not there yet while players are loading
		return false; // don't follow the HREF
	};
	getCurrentTime(){
      // WaveSurfer has no .paused property, only isPlaying()
      const paused = this.mediaType==="wavesurfer" ? !this.player.isPlaying() : this.player.paused;
      if(paused) return -1;
		switch(this.mediaType){
			case "audio": return this.player.currentTime;
         case "wavesurfer": return this.player.getCurrentTime();
			case "vidstack": return this.player.currentTime;
			case "playerjs": return this.player.currentTime;
		}
	}
	pause(){
		switch(this.mediaType){
			case "audio": if(!this.player.paused) this.player.pause(); return;
         case "wavesurfer": this.player.pause(); return;
			case "vidstack": if(!this.player.paused) this.player.pause(); return;
			case "playerjs": this.player.pause(); return;
		}
	}
};



class Emphasis{
	static instance = undefined;
	dt = 1000; // ms
	interval = undefined;
   spansPlaying = [];
	constructor(){
		this.interval = setInterval(()=>this.emphasize(), this.dt);
	};
	getActiveTimestamp(){
		// console.warn(SyncMedia.instances);
		let ssm = SyncMedia.instances.filter(function(sm){ return sm.getCurrentTime()>=0; });
		console.assert(ssm.length <= 1);
		if(ssm.length==0) return undefined;
		let sm = ssm[0];
		let time = sm.getCurrentTime();
		// console.log('Current time:',time);
      // FIXME: sm.timestamps are sorted, use better search
		// the last timestamp lasts until the end of the media
		for(let i=0; i < sm.timestamps.length; i++){
			const next = sm.timestamps[i+1]?.time ?? Infinity;
			if(sm.timestamps[i].time<=time && time<next){
				return sm.timestamps[i];
			}
		}
		return undefined;
	}
	removeEmphasis(){
      for(const span of this.spansPlaying) span.classList.remove('syncmedia-currently-playing');
      this.spansPlaying = [];
   }
	emphasize(){
		const ts=this.getActiveTimestamp();
		if(ts === undefined){ this.removeEmphasis(); return; }
      if(ts.spans.length>0 && ts.spans[0]==this.spansPlaying[0]) return;
      this.removeEmphasis();
      for(const span of ts.spans) span.classList.add('syncmedia-currently-playing');
      if(document.documentElement.dataset.syncmediaFollow){ ts.spans[0].scrollIntoView({behavior:'auto',block:'nearest',inline:'nearest'}); }
      this.spansPlaying=ts.spans;
	}
};



class SyncmediaShowSwitcher {
   static states=['symbol','timestamp','hidden'];
	constructor(){
      this.setShow(localStorage.getItem('syncmedia-show') ?? SyncmediaShowSwitcher.states[0]);
      document.querySelectorAll(".syncmedia-switch-button").forEach((el) => { el.addEventListener("click", () => this.nextShow() ); });
	}
	setShow(state){
      if(!SyncmediaShowSwitcher.states.includes(state)) state='';
      if(state===''){ localStorage.removeItem('syncmedia-show'); delete document.documentElement.dataset.syncmediaShow; return; }
      document.documentElement.dataset.syncmediaShow=state;
      localStorage.setItem('syncmedia-show',state);
   }
	nextShow(){
      console.log('nextShow');
      const s = SyncmediaShowSwitcher.states;
      const cur = localStorage.getItem('syncmedia-show') ?? document.documentElement.dataset.syncmediaShow ?? s[0];
      this.setShow(s[(s.indexOf(cur)+1)%s.length]);
	}
};

class SyncmediaFollowToggle{
   constructor(){
      this.setFollow(localStorage.getItem('syncmedia-follow'));
      document.querySelectorAll(".syncmedia-follow-button").forEach((el) => { el.addEventListener("click", () => this.toggle() ); });
   }
   setFollow(state){
      if(!state){ localStorage.removeItem('syncmedia-follow'); delete document.documentElement.dataset.syncmediaFollow; }
      else { localStorage.setItem('syncmedia-follow',true); document.documentElement.dataset.syncmediaFollow=true; }
   }
   toggle(){
      console.log('toggle');
      if(document.documentElement.dataset.syncmediaFollow) this.setFollow(undefined);
      else this.setFollow(true);
   }
}


document.addEventListener("DOMContentLoaded", async() => {

	/* construct player instances in <div class="syncmedia-player"> */
	// console.log('Iterating over all syncmedia-player divs');
	for(let div of Array.from(document.querySelectorAll("div.syncmedia-player"))){
		console.log(div)
		// failure of one player must not prevent creating the others
		try{ SyncMedia.instances.push(await SyncMedia.make(div)); }
		catch(err){ console.error('Failed to create player for',div.getAttribute('data-uri'),err); }
	}
	if(SyncMedia.instances.length==0){
      // hide all syncmedia icons in the navbar, if present
      document.querySelectorAll(".syncmedia-follow-button").forEach((el) => { el.parentElement.style.display="none"; });
      document.querySelectorAll(".syncmedia-switch-button").forEach((el) => { el.parentElement.style.display="none"; });
      return;
   };

   // toggle timestamps icon
   new SyncmediaShowSwitcher();
   new SyncmediaFollowToggle();

	/* construct a single emphasizer instance */
	Emphasis.instance = new Emphasis();
});

