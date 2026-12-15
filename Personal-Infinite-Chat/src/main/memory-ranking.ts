// Local concept matches support common English and Chinese chat vocabulary.
// Exact words and character shingles still contribute outside this vocabulary.
const concepts: [string,RegExp][] = [
  ["backup",/\b(backup|snapshot|copy|restore|recovery)\b|备份|恢复|还原|快照/iu],
  ["speed",/\b(fast|quick|latency|performance|speed|throughput)\b|速度|性能|延迟|吞吐/iu],
  ["credential",/\b(auth|authorization|authentication|credential|sign[- ]?in|log[- ]?in|oauth)\b|授权|凭证|登录|认证/iu],
  ["storage",/\b(database|storage|persist|sqlite|retention)\b|数据库|存储|持久化|保存/iu],
  ["release",/\b(install|installer|deployment|release|package|ship)\b|发布|安装|打包|部署/iu],
  ["testing",/\b(test|verification|validation|check|assertion)\b|测试|验收|验证|检查/iu],
  ["decision",/\b(decide|decision|approve|choose|chosen)\b|决定|通过|选用|批准/iu],
  ["cost",/\b(cost|charge|billing|price|pricing|budget|fee)\b|费用|计费|预算|价格/iu],
  ["privacy",/\b(privacy|isolation|local|private|confidential)\b|隔离|隐私|本机|私密/iu],
  ["language",/\b(translate|language|english|mandarin|chinese)\b|翻译|中文|英文|语言/iu],
  ["layout",/\b(interface|layout|screen|design|ui)\b|界面|布局|屏幕|设计/iu],
  ["pending",/\b(todo|pending|task|unfinished|remaining)\b|待办|任务|未完|剩余/iu],
  ["concurrency",/\b(concurrent|concurrency|parallel|simultaneous)\b|并发|并行|同时/iu],
  ["safety",/\b(encrypt|encryption|protect|secure|security)\b|加密|防护|安全/iu]
];

export function lexicalTerms(input: string): string[] {
  return (input.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []).slice(0,24);
}

export function features(input: string): Map<string,number> {
  const weights = new Map<string,number>();
  const text = input.normalize("NFKC").toLowerCase();
  for (const [name,pattern] of concepts) if (pattern.test(text)) weights.set("concept:"+name,4);
  for (const term of lexicalTerms(text)) {
    weights.set("term:"+term,2);
    const chars = Array.from(term);
    for (let offset=0;offset+2<=chars.length;offset++) {
      const shingle = chars.slice(offset,offset+2).join("");
      weights.set("shingle:"+shingle,0.25);
    }
  }
  return weights;
}

export function similarity(left: Map<string,number>, right: Map<string,number>): number {
  let product = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (const [key,weight] of left) {
    product += weight*(right.get(key) ?? 0);
    leftNorm += weight*weight;
  }
  for (const weight of right.values()) rightNorm += weight*weight;
  return leftNorm && rightNorm ? product/Math.sqrt(leftNorm*rightNorm) : 0;
}
