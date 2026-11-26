/** External model substitute: real Harness loop, deterministic Chinese response. */
import { LlmAdapter } from '../../../../packages/llm/llm/lib/index.js';
export const inject=['llm'];
export function apply(ctx) {
 const calls=[]; ctx.provide('learningMockCalls',calls);
 class Mock extends LlmAdapter {
  async *stream(options) {
   calls.push(options);
   const text='先用一道短题找起点：你想先看数学还是英语？发一题也可以。';
   yield {type:'block-start',index:0,blockType:'text'};
   yield {type:'text-delta',index:0,text};
   yield {type:'block-end',index:0,block:{type:'text',text}};
   yield {type:'finish',reason:{kind:'stop'}};
  }
 }
 ctx.llm.registerAdapter(['learning-mock'],new Mock());
}
