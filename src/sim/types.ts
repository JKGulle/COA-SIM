export type Format = 'R'|'I'|'S'|'B'|'U'|'J'|'SYS';
export type Instruction = { op:string; rd?:number; rs1?:number; rs2?:number; imm?:number; address:number; source:string; line:number; format:Format; encoding:number; label?:string; pseudo?:string };
export type MachineState = { regs:Uint32Array; pc:number; ir:number; cycles:number; status:'ready'|'running'|'paused'|'halted'|'error'; reason:string; current?:Instruction; lastAction:string; touched:number[]; memoryTouched?:number; branchTaken?:boolean };
export const PROGRAM_START=0x100, MEMORY_SIZE=0x1000, WORD_SIZE=4;
export const ABI:Record<number,string>={0:'zero',1:'ra',2:'sp',3:'gp',4:'tp',5:'t0',6:'t1',7:'t2',8:'s0/fp',9:'s1',10:'a0',11:'a1',12:'a2',13:'a3',14:'a4',15:'a5',16:'a6',17:'a7',18:'s2',19:'s3',20:'s4',21:'s5',22:'s6',23:'s7',24:'s8',25:'s9',26:'s10',27:'s11',28:'t3',29:'t4',30:'t5',31:'t6'};
export const regName=(n:number)=>`x${n} (${ABI[n]})`;
export const u32=(n:number)=>n>>>0; export const s32=(n:number)=>n|0; export const hex=(n:number,d=8)=>`0x${u32(n).toString(16).padStart(d,'0')}`;
