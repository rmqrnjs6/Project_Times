// Fixed-policy arithmetic. No model inference or factuality judgement occurs here.
function scoreQ6(raw){
  const error = 'Q6 requires six present scores from 0 to 100 with at most three decimal places.';
  if (!Array.isArray(raw) || raw.length !== 6) throw new TypeError(error);
  const weights = [25,20,10,10,10,10];
  let numerator = 0n;
  for (let i = 0; i < weights.length; i++) {
    // Iteration helpers such as some/reduce skip sparse array holes.
    if (!Object.hasOwn(raw, i)) throw new TypeError(error);
    const n = raw[i];
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 100) throw new TypeError(error);
    const milli = Math.round(n * 1000);
    // Compare with the canonical three-decimal numeric value; no tolerance inflation.
    if (n !== milli / 1000) throw new TypeError(error);
    numerator += BigInt(weights[i]) * BigInt(i === 5 ? 100000 - milli : milli);
  }
  return {total:Number(numerator)/85000,numerator:numerator.toString(),denominator:85000,policy:'q6-v2',source:'provided-synthetic-raw'};
}
if(typeof module!=='undefined')module.exports={scoreQ6};
