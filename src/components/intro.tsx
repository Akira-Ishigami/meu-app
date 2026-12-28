const PIECES = ["anel", "esquerda", "direita", "codigo", "chute", "grafico", "traco", "moldura", "inteiro"] as const;
const url = (piece: string) => `/icons/abertura/${piece}.webp`;

// Roda antes de a tela aparecer: a abertura toca uma vez a cada vez que o app é aberto, e não a cada tela.
// A palavra do dia pode já estar aberta por baixo, então o toque que pula
// é ouvido no documento e o clique dele não chega aos botões.
// Se o desenho demorar a chegar, o app abre direto.
const START = `(()=>{const root=document.documentElement,box=document.getElementById("abertura");
if(location.pathname.startsWith("/oauth"))return;
try{if(sessionStorage.getItem("meu-dia-abertura"))return;sessionStorage.setItem("meu-dia-abertura","1");sessionStorage.setItem("meu-dia-palavra","1")}catch{return}
const end=()=>{delete root.dataset.intro};
root.dataset.intro="wait";
const only=e=>{e.preventDefault();e.stopPropagation()};
document.addEventListener("pointerdown",()=>{if(!root.dataset.intro)return;end();document.addEventListener("click",only,{once:true,capture:true});setTimeout(()=>document.removeEventListener("click",only,true),600)},{capture:true});
box.addEventListener("animationend",e=>{if(e.target===box)end()});
const load=Promise.all(${JSON.stringify(PIECES.map(url))}.map(src=>{const i=new Image();i.src=src;return i.decode()}));
Promise.race([load,new Promise((_,no)=>setTimeout(no,1500))]).then(()=>{if(root.dataset.intro){root.dataset.intro="play";setTimeout(end,4000)}},end)})()`;

/** Abertura do app: o ícone se monta, o traço corta o "A" e a tela aparece. */
export function Intro() {
  return (
    <>
      <div id="abertura" className="intro" aria-hidden="true">
        <div className="intro-stage">
          <i className="intro-glow" />
          {PIECES.map((piece) => <i key={piece} className={`intro-piece intro-${piece}`} style={{ backgroundImage: `url(${url(piece)})` }} />)}
          <i className="intro-spark" />
          <i className="intro-flash" />
          <i className="intro-shine" />
        </div>
        <p className="intro-name">{[..."Meu Dia"].map((letter, i) => <span key={i} style={{ animationDelay: `${1500 + i * 45}ms` }}>{letter}</span>)}</p>
      </div>
      <script dangerouslySetInnerHTML={{ __html: START }} />
    </>
  );
}
