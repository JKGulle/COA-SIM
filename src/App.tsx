import {
  ChangeEvent,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Activity,
  BookOpen,
  Check,
  ChevronDown,
  CircleStop,
  Code2,
  Download,
  FastForward,
  FolderOpen,
  Maximize2,
  MemoryStick,
  Pause,
  Play,
  RotateCcw,
  Save,
  Settings2,
  Square,
} from "lucide-react";
import { assemble } from "./sim/assembler";
import { Machine } from "./sim/machine";
import { ABI, hex, Instruction, MEMORY_SIZE, PROGRAM_START } from "./sim/types";

const samples: Record<string, { name: string; code: string }> = {
  addition: {
    name: "Basic arithmetic",
    code: `# Basic arithmetic and logical operations\n# t0 = 19, t1 = 23, a0 = 42\nli t0, 19\nli t1, 23\nadd a0, t0, t1\necall`,
  },
  array: {
    name: "Array sum",
    code: `# Sum values stored in unified memory\nli t0, 0x300\nli t1, 10\nsw t1, 0(t0)\nli t1, 20\nsw t1, 4(t0)\nli t1, 30\nsw t1, 8(t0)\nlw a0, 0(t0)\nlw t2, 4(t0)\nadd a0, a0, t2\nlw t2, 8(t0)\nadd a0, a0, t2\necall`,
  },
  loop: {
    name: "Loop and branch",
    code: `# Count from zero to five\nli t0, 0\nli t1, 5\nloop: addi t0, t0, 1\nblt t0, t1, loop\nmv a0, t0\necall`,
  },
  function: {
    name: "Function call",
    code: `# jal saves a return address; ret uses jalr\nli a0, 40\njal ra, double\necall\ndouble: addi a0, a0, 2\nret`,
  },
  unified: {
    name: "Unified memory",
    code: `# Instructions and data share one address space\nli t0, 0x340\nli t1, 0xCAFE\nsw t1, 0(t0)\nlw a0, 0(t0)\necall`,
  },
};

const instructions = new Set([
  "add",
  "sub",
  "and",
  "or",
  "xor",
  "sll",
  "srl",
  "sra",
  "slt",
  "sltu",
  "addi",
  "andi",
  "ori",
  "xori",
  "slli",
  "srli",
  "srai",
  "slti",
  "sltiu",
  "lw",
  "sw",
  "beq",
  "bne",
  "blt",
  "bge",
  "bltu",
  "bgeu",
  "jal",
  "jalr",
  "lui",
  "auipc",
  "ecall",
  "li",
  "mv",
  "j",
  "ret",
  "nop",
]);

const registerNames =
  /^(x(?:[0-9]|[12][0-9]|3[01])|zero|ra|sp|gp|tp|t[0-6]|s(?:[0-9]|1[01])|fp|a[0-7])$/i;

function highlightLine(line: string): ReactNode[] {
  const commentStart = line.search(/#|\/\//);
  const source = commentStart >= 0 ? line.slice(0, commentStart) : line;
  const comment = commentStart >= 0 ? line.slice(commentStart) : "";
  const parts = source.split(/(\s+|[(),:])/g).filter(Boolean);
  const nodes = parts.map((part, index) => {
    const lower = part.toLowerCase();
    let className = "syntax-punctuation";
    if (/^\s+$/.test(part)) className = "syntax-space";
    else if (instructions.has(lower)) className = "syntax-instruction";
    else if (registerNames.test(part)) className = "syntax-register";
    else if (/^-?(0x[\da-f]+|\d+)$/i.test(part)) className = "syntax-number";
    else if (/^[a-z_]\w*$/i.test(part)) className = "syntax-label";
    return (
      <span className={className} key={`${part}-${index}`}>
        {part}
      </span>
    );
  });
  if (comment)
    nodes.push(
      <span className="syntax-comment" key="comment">
        {comment}
      </span>,
    );
  return nodes;
}

function App() {
  const cpu = useRef(new Machine()).current;
  const [code, setCode] = useState(samples.addition.code);
  const [program, setProgram] = useState<Instruction[]>([]);
  const [sample, setSample] = useState("addition");
  const [speed, setSpeed] = useState(500);
  const [clock, setClock] = useState("100 MHz");
  const fileInput = useRef<HTMLInputElement>(null);
  const [, render] = useState(0);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("Listing");
  const [registerTab, setRegisterTab] = useState("Registers");
  const [bottomCollapsed, setBottomCollapsed] = useState(false);
  const [showArchitectureLimits, setShowArchitectureLimits] = useState(false);
  const highlightRef = useRef<HTMLPreElement>(null);
  const s = cpu.state;
  const refresh = () => render((x) => x + 1);
  const load = () => {
    try {
      const p = assemble(code);
      cpu.load(p);
      setProgram(p);
      setError("");
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      cpu.state.status = "error";
      refresh();
    }
  };
  const step = () => {
    if (!program.length) {
      try {
        const assembled = assemble(code);
        cpu.load(assembled);
        setProgram(assembled);
        setError("");
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        cpu.state.status = "error";
        refresh();
        return;
      }
    }
    cpu.state.status = "running";
    cpu.step();
    if (cpu.state.status === "running") cpu.state.status = "paused";
    refresh();
  };
  const reset = () => {
    cpu.reset();
    setProgram([]);
    setError("");
    refresh();
  };
  const goBack = () => {
    if (!cpu.back()) cpu.state.reason = "Nothing to undo yet.";
    refresh();
  };
  const saveLocal = () => {
    localStorage.setItem("coa-sim-program", code);
    cpu.state.reason = "Program saved locally.";
    refresh();
  };
  const loadLocal = () => {
    const saved = localStorage.getItem("coa-sim-program");
    if (saved === null) {
      cpu.state.reason = "No locally saved program found.";
    } else {
      setCode(saved);
      cpu.state.reason = "Saved program loaded into the editor.";
    }
    refresh();
  };
  const exportSource = () => {
    const url = URL.createObjectURL(new Blob([code], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "my-program.s";
    link.click();
    URL.revokeObjectURL(url);
  };
  const importSource = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCode(String(reader.result ?? ""));
      setError("");
      cpu.state.reason = `${file.name} imported into the editor.`;
      refresh();
    };
    reader.readAsText(file);
    event.target.value = "";
  };
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  };
  useEffect(() => {
    if (s.status !== "running") return;
    const id = setInterval(() => {
      cpu.step();
      if (cpu.state.cycles >= 1000) {
        cpu.state.status = "error";
        cpu.state.reason = "Instruction limit reached (1,000).";
      }
      refresh();
    }, speed);
    return () => clearInterval(id);
  }, [s.status, speed]);
  const current = program.find((i) => i.address === s.pc) || s.current;
  const memoryRows = useMemo(
    () => Array.from({ length: 12 }, (_, i) => PROGRAM_START + i * 4),
    [program, s.cycles],
  );

  return (
    <div className="sim-shell">
      <input
        ref={fileInput}
        type="file"
        accept=".s,.asm,.txt"
        hidden
        onChange={importSource}
      />
      <header className="appbar">
        <div className="app-brand">
          <div>
            <strong>COA Simulator - JKGulle</strong>
            <small>RV321 | single-cycle | Von Neumann</small>
          </div>
        </div>
        <nav className="main-actions">
          <button className="nav-btn accent" onClick={load}>
            <Code2 size={15} /> Assemble <kbd>⌘</kbd>
          </button>
          <button
            className="nav-btn green"
            onClick={() => {
              if (!program.length) load();
              cpu.state.status = "running";
              refresh();
            }}
          >
            <Play size={13} fill="currentColor" /> Run
          </button>
          <button className="nav-btn step-btn" onClick={step}>
            Step <kbd>F10</kbd>
          </button>
          <button className="nav-btn" onClick={goBack}>
            Back
          </button>
          <button
            className="nav-btn danger"
            onClick={() => {
              cpu.state.status = "paused";
              refresh();
            }}
          >
            <CircleStop size={14} /> Stop
          </button>
          <button className="nav-btn reset-btn" onClick={reset}>
            Reset
          </button>
          <button
            className="nav-btn exit"
            onClick={() => {
              cpu.state.status = "halted";
              cpu.state.reason = "Simulator session ended.";
              refresh();
            }}
          >
            Exit
          </button>
        </nav>
        <label className="sample-picker">
          <span>Sample</span>
          <select
            value={sample}
            onChange={(e) => {
              setSample(e.target.value);
              setCode(samples[e.target.value].code);
              setError("");
            }}
          >
            <option value="">Load sample...</option>
            {Object.entries(samples).map(([key, v]) => (
              <option key={key} value={key}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
      </header>

      <div className="toolbar">
        <label>
          Observe{" "}
          <select>
            <option>Instruction</option>
            <option>Cycle</option>
            <option>Datapath</option>
          </select>
        </label>
        <label>
          Speed{" "}
          <select
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          >
            <option value={800}>Slow</option>
            <option value={500}>Medium</option>
            <option value={220}>Fast</option>
          </select>
        </label>
        <label>
          Clock{" "}
          <select
            value={clock}
            onChange={(e) => {
              setClock(e.target.value);
              cpu.state.reason = `Clock frequency set to ${e.target.value}.`;
              refresh();
            }}
          >
            <option>10 MHz</option>
            <option>25 MHz</option>
            <option>50 MHz</option>
            <option>100 MHz</option>
            <option>250 MHz</option>
            <option>500 MHz</option>
          </select>
        </label>
        <span>
          PC <b>{hex(s.pc)}</b>
        </span>
        <i />{" "}
        <span>
          Cycle <b>{s.cycles}</b>
        </span>
        <span>
          retired <b>{s.cycles}</b>
        </span>
        <div className="toolbar-right">
          <button onClick={toggleFullscreen}>
            <Maximize2 size={14} /> Fullscreen
          </button>
          <button onClick={exportSource}>
            <Download size={14} /> Export .s
          </button>
          <button onClick={() => fileInput.current?.click()}>
            <FolderOpen size={14} /> Import
          </button>
        </div>
      </div>
      <div className="projectbar">
        <div className="project-name">
          <span className="ready-dot" />
          my-program
        </div>
        <button onClick={saveLocal}>
          <Save size={14} /> Save locally
        </button>
        <select
          defaultValue=""
          onChange={(e) => {
            if (e.target.value === "saved") loadLocal();
            e.target.value = "";
          }}
        >
          <option>Load saved...</option>
          <option value="saved">Load saved program</option>
        </select>
        <span className="crumb">›</span>
        <button
          className="limits"
          onClick={() => setShowArchitectureLimits((value) => !value)}
          aria-expanded={showArchitectureLimits}
        >
          <Settings2 size={13} /> Architecture limits
        </button>
        <span className="arch-chip">RV32I · 32-bit</span>
      </div>
      <div className={`notice ${error ? "error" : ""}`}>
        <span className="notice-icon">{error ? "!" : <Check size={13} />}</span>
        {error ||
          (s.status === "ready"
            ? "Ready to assemble. Write some RISC-V code and press Assemble."
            : s.reason)}
        <span className="notice-end">
          {program.length
            ? `${program.length} INSTRUCTIONS LOADED`
            : "NO PROGRAM LOADED"}
        </span>
      </div>
      {showArchitectureLimits && (
        <section
          className="architecture-panel"
          aria-label="Architecture limits"
        >
          <div className="architecture-head">
            <div>
              <span className="architecture-kicker">SIMULATOR CONTRACT</span>
              <h2>Architecture limits</h2>
            </div>
            <button
              onClick={() => setShowArchitectureLimits(false)}
              aria-label="Close architecture limits"
            >
              ×
            </button>
          </div>
          <div className="architecture-grid">
            <div>
              <span>PC start</span>
              <strong>{hex(PROGRAM_START)}</strong>
              <small>Programs are loaded here.</small>
            </div>
            <div>
              <span>Memory</span>
              <strong>{MEMORY_SIZE / 1024} KB</strong>
              <small>One unified byte-addressable space.</small>
            </div>
            <div>
              <span>Word size</span>
              <strong>32-bit</strong>
              <small>Values wrap at 32 bits.</small>
            </div>
            <div>
              <span>Endianness</span>
              <strong>Little-endian</strong>
              <small>Lowest byte uses the lowest address.</small>
            </div>
            <div>
              <span>Registers</span>
              <strong>32 × x0–x31</strong>
              <small>x0 always reads as zero.</small>
            </div>
            <div>
              <span>Alignment</span>
              <strong>4-byte words</strong>
              <small>Misaligned lw/sw accesses stop execution.</small>
            </div>
            <div>
              <span>Stop instruction</span>
              <strong>ecall</strong>
              <small>Handled as a simulator halt.</small>
            </div>
            <div>
              <span>Safety limit</span>
              <strong>1,000 steps</strong>
              <small>Prevents infinite execution loops.</small>
            </div>
          </div>
          <p>
            These limits are teaching choices for this RV32I subset. Invalid
            instructions, invalid addresses, and jumps to unloaded memory
            produce readable execution errors.
          </p>
        </section>
      )}

      <main className="workbench">
        <section className="editor-pane">
          <div className="pane-head">
            <strong>Assembly editor</strong>
            <span>RISC-V · RV32I</span>
            <em>CTRL + ENTER to assemble</em>
            <button aria-label="Clear editor" onClick={() => setCode("")}>
              <Square size={13} />
            </button>
          </div>
          <div className="editor-wrap">
            <div className="line-numbers">
              {code.split("\n").map((_, i) => (
                <span
                  className={current?.line === i + 1 ? "active-line" : ""}
                  key={i}
                >
                  {i + 1}
                </span>
              ))}
            </div>
            <div className="code-editor">
              <pre
                className="code-highlighter"
                ref={highlightRef}
                aria-hidden="true"
              >
                {code.split("\n").map((line, index) => (
                  <span
                    className={
                      current?.line === index + 1 ? "highlight-line" : ""
                    }
                    key={index}
                  >
                    {highlightLine(line)}
                    {"\n"}
                  </span>
                ))}
              </pre>
              <textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onScroll={(e) => {
                  if (highlightRef.current) {
                    highlightRef.current.scrollTop = e.currentTarget.scrollTop;
                    highlightRef.current.scrollLeft =
                      e.currentTarget.scrollLeft;
                  }
                }}
                spellCheck={false}
                aria-label="Assembly source code"
              />
            </div>
          </div>
        </section>
        <section className="register-pane">
          <div className="pane-tabs">
            {["Registers", "Encoding", "Control"].map((name) => (
              <button
                className={registerTab === name ? "selected" : ""}
                onClick={() => setRegisterTab(name)}
                key={name}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="register-note">
            {registerTab === "Registers"
              ? "x0 stays 0. sp starts at the top of memory."
              : registerTab === "Encoding"
                ? `IR ${hex(s.ir)} · ${current?.format ?? "No instruction"}-format`
                : `${s.current?.op ?? "Ready"} · ${s.lastAction}`}
          </div>
          <div className="register-head">
            <span>Reg</span>
            <span>ABI</span>
            <span>Hex</span>
            <span>Signed</span>
          </div>
          {Array.from({ length: 32 }, (_, i) => (
            <div
              className={`register-row ${s.touched.includes(i) ? "changed" : ""}`}
              key={i}
            >
              <span>x{i}</span>
              <span>{ABI[i]}</span>
              <code>{hex(s.regs[i])}</code>
              <b>{s.regs[i] | 0}</b>
            </div>
          ))}
        </section>
      </main>

      <section className={`bottom-panel ${bottomCollapsed ? "collapsed" : ""}`}>
        <div className="bottom-tabs">
          <button
            className="collapse"
            onClick={() => setBottomCollapsed((value) => !value)}
          >
            {bottomCollapsed ? "⌃ Expand" : "⌄ Collapse"}
          </button>
          {[
            "Listing",
            "Memory",
            "Log",
            "Console",
            "Metrics",
            "Diagnostics",
          ].map((t) => (
            <button
              className={tab === t ? "active" : ""}
              onClick={() => setTab(t)}
              key={t}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="bottom-content">
          {tab === "Listing" && (
            <div className="listing-list">
              {program.length ? (
                program.map((instruction) => (
                  <div
                    className={`listing-row ${instruction.address === s.pc ? "active" : ""}`}
                    key={instruction.address}
                  >
                    <code>{hex(instruction.address)}</code>
                    <strong>{instruction.source}</strong>
                    <span>
                      {instruction.address === s.pc
                        ? "current PC"
                        : `line ${instruction.line}`}
                    </span>
                  </div>
                ))
              ) : (
                <div className="empty-state">
                  <strong>Nothing assembled yet</strong>
                  <span>
                    Your instructions will appear here after assembly.
                  </span>
                </div>
              )}
            </div>
          )}
          {tab === "Memory" && (
            <div className="memory-list">
              {memoryRows.map((addr) => {
                const ins = program.find((i) => i.address === addr);
                return (
                  <div
                    className={
                      addr === s.pc || addr === s.memoryTouched
                        ? "memory-row hit"
                        : "memory-row"
                    }
                    key={addr}
                  >
                    <code>{hex(addr)}</code>
                    <code>{hex(cpu.readWord(addr))}</code>
                    <span>
                      {ins
                        ? `instruction · ${ins.source}`
                        : addr === s.memoryTouched
                          ? "data · load/store target"
                          : "unused"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          {tab === "Log" && (
            <div className="execution-log">
              {cpu.log.length ? (
                cpu.log.map((entry, index) => (
                  <div className="log-row" key={`${entry.cycle}-${index}`}>
                    <code>#{entry.cycle}</code>
                    <code>{hex(entry.address)}</code>
                    <strong>{entry.source}</strong>
                    <span>{entry.action}</span>
                  </div>
                ))
              ) : (
                <div className="empty-state">
                  <Activity size={17} />
                  <strong>No instructions executed yet.</strong>
                </div>
              )}
            </div>
          )}
          {tab === "Console" && (
            <div className="console-output">
              <code>&gt; simulator.status = "{s.status}"</code>
              <code>&gt; {s.reason}</code>
              {s.status === "halted" && (
                <code>&gt; ecall: execution halted safely.</code>
              )}
              {s.status === "error" && (
                <code className="console-error">&gt; error: {s.reason}</code>
              )}
            </div>
          )}
          {tab === "Metrics" && (
            <div className="tab-grid">
              <div className="tab-card">
                <span>Instructions loaded</span>
                <strong>{program.length}</strong>
              </div>
              <div className="tab-card">
                <span>Cycles / retired</span>
                <strong>{s.cycles}</strong>
              </div>
              <div className="tab-card">
                <span>Clock setting</span>
                <strong>{clock}</strong>
              </div>
              <div className="tab-card">
                <span>Current PC</span>
                <strong>{hex(s.pc)}</strong>
              </div>
            </div>
          )}
          {tab === "Diagnostics" && (
            <div className="diagnostics-list">
              <div className="diagnostic-row">
                <span className="diagnostic-ok">●</span>
                <strong>CPU state</strong>
                <span>{s.status}</span>
              </div>
              <div className="diagnostic-row">
                <span className="diagnostic-ok">●</span>
                <strong>Register invariant</strong>
                <span>x0 = {s.regs[0]} (must remain 0)</span>
              </div>
              <div className="diagnostic-row">
                <span
                  className={
                    s.status === "error" ? "diagnostic-error" : "diagnostic-ok"
                  }
                >
                  ●
                </span>
                <strong>Execution message</strong>
                <span>{s.reason}</span>
              </div>
              <div className="diagnostic-row">
                <span className="diagnostic-ok">●</span>
                <strong>Memory model</strong>
                <span>Unified, {MEMORY_SIZE / 1024} KB, little-endian</span>
              </div>
            </div>
          )}
          {tab !== "Listing" &&
            tab !== "Memory" &&
            tab !== "Log" &&
            tab !== "Console" &&
            tab !== "Metrics" &&
            tab !== "Diagnostics" && (
              <div className="empty-state">
                <Activity size={17} />
                <strong>{tab} will fill as the simulator runs.</strong>
              </div>
            )}
        </div>
      </section>
    </div>
  );
}
export default App;
