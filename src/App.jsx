import { useState, useRef, useCallback } from "react";

const JSON_SCHEMA = `{
  "drugs": [
    {
      "brand": "Brand Name",
      "generic": "Generic Name",
      "drugClass": "Drug Class",
      "uses": ["use1", "use2"],
      "sideEffects": {
        "common": ["effect1", "effect2"],
        "serious": ["effect1", "effect2"]
      },
      "interactions": ["drug1", "drug2"],
      "warnings": ["warning1"],
      "dosageForms": ["tablet", "capsule"]
    }
  ]
}`;

const SYSTEM_PROMPT = `You are a clinical pharmacist AI. Provide detailed drug information.
Respond ONLY with valid JSON in this exact format (no markdown, no backticks):
${JSON_SCHEMA}
If no drugs are found/recognized, return: {"drugs": [], "error": "No medicines found"}`;

async function analyzeImage(base64Image, mediaType) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 1000,
      system: SYSTEM_PROMPT,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: base64Image } },
          { type: "text", text: "Identify ALL drug/medicine brand names in this pharmacy screenshot and return their full information." }
        ]
      }]
    })
  });
  const data = await response.json();
  const text = data.content?.map(b => b.text || "").join("") || "";
  return JSON.parse(text.replace(/```json|```/g, "").trim());
}

async function analyzeText(drugNames) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 1000,
      system: SYSTEM_PROMPT,
      messages: [{
        role: "user",
        content: `Provide complete drug information for these medications: ${drugNames}`
      }]
    })
  });
  const data = await response.json();
  const text = data.content?.map(b => b.text || "").join("") || "";
  return JSON.parse(text.replace(/```json|```/g, "").trim());
}

function DrugCard({ drug }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, marginBottom: 14, overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{ width: "100%", padding: "16px 20px", background: "none", border: "none", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center", textAlign: "left" }}
      >
        <div>
          <div style={{ fontSize: 17, fontWeight: 700, color: "#0f172a", fontFamily: "Georgia, serif" }}>{drug.brand}</div>
          <div style={{ fontSize: 13, color: "#64748b", marginTop: 2 }}>{drug.generic} · <span style={{ color: "#0ea5e9" }}>{drug.drugClass}</span></div>
        </div>
        <span style={{ fontSize: 20, color: "#94a3b8", transform: open ? "rotate(180deg)" : "none", transition: "transform .2s" }}>▾</span>
      </button>
      {open && (
        <div style={{ padding: "0 20px 20px", borderTop: "1px solid #f1f5f9" }}>
          <Section label="Uses" items={drug.uses} color="#0ea5e9" />
          <Section label="Common Side Effects" items={drug.sideEffects?.common} color="#f59e0b" />
          <Section label="Serious Side Effects" items={drug.sideEffects?.serious} color="#ef4444" />
          <Section label="Drug Interactions" items={drug.interactions} color="#8b5cf6" />
          <Section label="Warnings" items={drug.warnings} color="#f97316" />
          {drug.dosageForms?.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 6 }}>Dosage Forms</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {drug.dosageForms.map((f, i) => (
                  <span key={i} style={{ background: "#f0fdf4", color: "#16a34a", border: "1px solid #bbf7d0", borderRadius: 99, padding: "2px 10px", fontSize: 12, fontWeight: 500 }}>{f}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Section({ label, items, color }) {
  if (!items?.length) return null;
  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 6 }}>{label}</div>
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {items.map((item, i) => (
          <li key={i} style={{ fontSize: 13.5, color: "#334155", marginBottom: 3, lineHeight: 1.5 }}>
            <span style={{ color }}>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function App() {
  const [mode, setMode] = useState("text"); // "text" | "image"
  const [image, setImage] = useState(null);
  const [imageData, setImageData] = useState(null);
  const [mediaType, setMediaType] = useState(null);
  const [textInput, setTextInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef();

  const processFile = (file) => {
    if (!file || !file.type.startsWith("image/")) { setError("Please upload an image file."); return; }
    const reader = new FileReader();
    reader.onload = (e) => {
      setImage(e.target.result);
      setImageData(e.target.result.split(",")[1]);
      setMediaType(file.type);
      setResult(null); setError(null);
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = useCallback((e) => {
    e.preventDefault(); setDragging(false);
    processFile(e.dataTransfer.files[0]);
  }, []);

  const analyze = async () => {
    setLoading(true); setError(null);
    try {
      let data;
      if (mode === "image") {
        if (!imageData) { setError("Please upload an image first."); return; }
        data = await analyzeImage(imageData, mediaType);
      } else {
        if (!textInput.trim()) { setError("Please enter drug names."); return; }
        data = await analyzeText(textInput.trim());
      }
      setResult(data);
    } catch (e) {
      setError("Failed to analyze. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const canAnalyze = mode === "image" ? !!imageData : !!textInput.trim();

  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", fontFamily: "system-ui, sans-serif" }}>
      {/* Header */}
      <div style={{ background: "#0f172a", padding: "20px 24px", display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ width: 36, height: 36, background: "linear-gradient(135deg, #0ea5e9, #6366f1)", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>💊</div>
        <div>
          <div style={{ color: "#fff", fontWeight: 700, fontSize: 18, fontFamily: "Georgia, serif" }}>PharmaScan</div>
          <div style={{ color: "#64748b", fontSize: 12 }}>Drug information from screenshots or drug names</div>
        </div>
      </div>

      <div style={{ maxWidth: 640, margin: "0 auto", padding: "28px 16px" }}>

        {/* Mode toggle */}
        <div style={{ display: "flex", background: "#e2e8f0", borderRadius: 10, padding: 4, marginBottom: 20 }}>
          {[["text", "⌨️ Type Drug Names"], ["image", "📋 Upload Screenshot"]].map(([m, label]) => (
            <button key={m} onClick={() => { setMode(m); setResult(null); setError(null); }}
              style={{
                flex: 1, padding: "10px", border: "none", borderRadius: 8, cursor: "pointer", fontWeight: 600, fontSize: 13,
                background: mode === m ? "#fff" : "transparent",
                color: mode === m ? "#0f172a" : "#64748b",
                boxShadow: mode === m ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                transition: "all .15s"
              }}>{label}</button>
          ))}
        </div>

        {/* Text input mode */}
        {mode === "text" && (
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 13, color: "#64748b", marginBottom: 8 }}>Enter one or more drug names, separated by commas</div>
            <textarea
              value={textInput}
              onChange={e => { setTextInput(e.target.value); setResult(null); }}
              placeholder="e.g. Panadol, Ebixa, Exelon"
              rows={3}
              style={{
                width: "100%", padding: "12px 14px", borderRadius: 10, border: "1.5px solid #cbd5e1",
                fontSize: 15, fontFamily: "system-ui, sans-serif", resize: "vertical",
                outline: "none", boxSizing: "border-box", color: "#0f172a",
                background: "#fff"
              }}
              onFocus={e => e.target.style.borderColor = "#0ea5e9"}
              onBlur={e => e.target.style.borderColor = "#cbd5e1"}
            />
          </div>
        )}

        {/* Image upload mode */}
        {mode === "image" && (
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current.click()}
            style={{
              border: `2px dashed ${dragging ? "#0ea5e9" : "#cbd5e1"}`, borderRadius: 14,
              padding: "32px 20px", textAlign: "center", cursor: "pointer",
              background: dragging ? "#f0f9ff" : "#fff", transition: "all .2s", marginBottom: 20
            }}
          >
            <input ref={inputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={e => processFile(e.target.files[0])} />
            {image ? (
              <div>
                <img src={image} alt="preview" style={{ maxHeight: 180, maxWidth: "100%", borderRadius: 8, marginBottom: 10 }} />
                <div style={{ fontSize: 13, color: "#64748b" }}>Click or drop to replace</div>
              </div>
            ) : (
              <div>
                <div style={{ fontSize: 40, marginBottom: 10 }}>📋</div>
                <div style={{ fontWeight: 600, color: "#334155", marginBottom: 4 }}>Drop pharmacy screenshot here</div>
                <div style={{ fontSize: 13, color: "#94a3b8" }}>or click to browse · PNG, JPG supported</div>
              </div>
            )}
          </div>
        )}

        {/* Analyze button */}
        <button
          onClick={analyze}
          disabled={loading || !canAnalyze}
          style={{
            width: "100%", padding: "14px", borderRadius: 10, border: "none",
            background: loading || !canAnalyze ? "#94a3b8" : "linear-gradient(135deg, #0ea5e9, #6366f1)",
            color: "#fff", fontWeight: 700, fontSize: 15,
            cursor: loading || !canAnalyze ? "not-allowed" : "pointer",
            marginBottom: 24, letterSpacing: "0.01em", transition: "background .2s"
          }}
        >
          {loading ? "Analyzing medications…" : "Analyze Medications"}
        </button>

        {error && (
          <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 10, padding: "14px 16px", color: "#dc2626", marginBottom: 20, fontSize: 14 }}>
            ⚠️ {error}
          </div>
        )}

        {result && (
          <div>
            <div style={{ fontSize: 13, color: "#64748b", marginBottom: 16 }}>
              Found <strong>{result.drugs.length}</strong> medication{result.drugs.length !== 1 ? "s" : ""} — tap each to expand
            </div>
            {result.drugs.length === 0 && (
              <div style={{ textAlign: "center", color: "#94a3b8", padding: "40px 0", fontSize: 15 }}>
                No medications detected. Try different names or a clearer screenshot.
              </div>
            )}
            {result.drugs.map((drug, i) => <DrugCard key={i} drug={drug} />)}
            <div style={{ fontSize: 11, color: "#94a3b8", textAlign: "center", marginTop: 20, lineHeight: 1.6 }}>
              For informational purposes only. Always consult a licensed pharmacist or physician before making medication decisions.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
