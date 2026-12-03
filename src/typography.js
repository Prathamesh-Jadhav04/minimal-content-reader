export const textSizes = [16, 19, 22, 25, 28];
export const settings = [
  {key:'fontFamily', label:'Font family', labels:['Sans','Serif'], values:['Inter, Arial, sans-serif','Georgia, serif'], initial:0},
  {key:'textSize', label:'Text size', labels:textSizes.map(n => n+' px'), values:textSizes, initial:1},
  {key:'lineHeight', label:'Line spacing', labels:['Compact','Standard','Relaxed'], values:[1.45,1.72,2], initial:1},
  {key:'lineWidth', label:'Line width', labels:['Narrow','Standard','Wide'], values:[48,65,80], initial:1}
];
