/* Grava a tabela da 2.0 no formato do site. Uso: node ml/tabela2.js <estrategia.bin> [201]  -> plataforma/mestre2-tabela.js (versão 20) ou mestre2-tabela-201.js (20.1)
 * As chances são arredondadas em 16 níveis: o arquivo baixa bem menor e a jogada praticamente não muda. */
const fs = require('fs'), zlib = require('zlib'), b = Buffer.from(fs.readFileSync(process.argv[2])), n = b.readUInt32LE(0);
for (let i = 4 + n * 4; i < b.length; i++) b[i] = Math.round(b[i] / 17) * 17;
const suf = process.argv[3] || '', arq = require('path').join(process.env.SAIDA || require('path').join(__dirname, '..', 'plataforma'), 'mestre2-tabela' + (suf ? '-' + suf : '') + '.js');
const js = '/* Estratégia do Mestre 2.0, gerada por ml/cfr2.js e ml/tabela2.js. Não editar à mão. */\n(function(r){var t={n:' + n + ',b64:"' + b.toString('base64') + '"};if(typeof module!=="undefined"&&module.exports)module.exports=t;else r.TrucoMestre2Tabela' + suf + '=t;})(typeof window!=="undefined"?window:globalThis);\n';
fs.writeFileSync(arq, js);
console.log(n + ' situações · ' + (js.length / 1e6).toFixed(1) + ' MB · baixa ' + (zlib.brotliCompressSync(Buffer.from(js), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }).length / 1e6).toFixed(1) + ' MB');
