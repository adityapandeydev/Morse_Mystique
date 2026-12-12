import { Scene, Ship, Stars, Wave } from "./parts";

/** The foot of the lighthouse at dusk. */
export function BaseScene() {
  return (
    <Scene align="xMaxYMax" className="base-scene">
      <defs>
        <linearGradient id="sweep" x1="1" x2="0">
          <stop stopColor="#fff2b3" stopOpacity=".8" />
          <stop offset="1" stopColor="#fff2b3" stopOpacity="0" />
        </linearGradient>
        <clipPath id="tower">
          <path d="M992 270h100l44 530H948z" />
        </clipPath>
      </defs>
      <Stars count={26} height={260} seed={77} />
      <circle cx="640" cy="640" r="92" fill="#ffd9a0" />
      <path d="M560 170c40-24 90-18 116-2 30-26 88-26 116 2 34-8 60 2 74 14H560z" fill="#c97b86" opacity=".55" />
      <path d="M0 660c140-46 260-40 380-12s180 26 330 44v30H0z" fill="#7a5a7c" />
      <g className="sweep">
        <polygon points="1042,222 -100,60 -100,400" fill="url(#sweep)" />
      </g>
      <Wave y={690} height={7} fill="#3d5f7a" />
      <g className="ship" data-state="solved" transform="translate(720 722) scale(.62)">
        <Ship hull="#22364f" n={1} />
      </g>
      <Wave y={730} height={9} fill="#274d63" back />

      <path d="M760 900c20-70 90-76 130-120 60-30 300-34 380 10 60 20 120 60 170 60v50z" fill="#2a2b45" />
      <path d="M1040 900c30-60 90-110 230-104 60 20 110 54 170 54v50z" fill="#1c1d35" />

      <path d="M1225 706l66-46 66 46v92h-132z" fill="#f3d9cc" />
      <path d="M1291 660l66 46v92h-66z" fill="#c99a9a" />
      <path d="M1212 712l79-56 79 56-8 10-71-50-71 50z" fill="#ff6a4d" />
      <rect x="1246" y="730" width="28" height="30" fill="#ffd75e" />

      <path d="M992 270h100l44 530H948z" fill="#fff4ea" />
      <g clipPath="url(#tower)">
        <path d="M900 350l300-40v84l-300 40zM900 520l300-40v88l-300 40zM900 700l300-40v92l-300 40z" fill="#ff6a4d" />
        <path d="M1062 260h120v560h-90z" fill="#3a1f4a" opacity=".3" />
      </g>
      <rect x="1030" y="430" width="24" height="38" rx="12" fill="#ffd75e" />
      <rect x="1026" y="600" width="26" height="42" rx="13" fill="#ffd75e" />
      <path d="M1014 800v-62a28 28 0 0156 0v62z" fill="#4b2333" />
      <path d="M1014 800v-62a28 28 0 0128-28v90z" fill="#ffd75e" />

      <rect x="970" y="256" width="144" height="18" rx="4" fill="#2a2b45" />
      <path d="M978 256v-26M1002 256v-26M1082 256v-26M1106 256v-26M976 230h132" stroke="#2a2b45" strokeWidth="5" />
      <rect x="1006" y="188" width="72" height="68" fill="#fff2b3" />
      <path d="M1030 188v68M1054 188v68" stroke="#2a2b45" strokeWidth="4" />
      <path d="M996 190c4-38 26-52 46-54 20 2 42 16 46 54z" fill="#ff6a4d" />
      <path d="M1042 136c20 2 42 16 46 54h-30c0-26-6-44-16-54z" fill="#b63f36" />
      <path d="M1042 138v-34" stroke="#2a2b45" strokeWidth="5" />
      <Wave y={856} height={10} fill="#173a50" />
    </Scene>
  );
}
