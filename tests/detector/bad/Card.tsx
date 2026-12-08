export function Card() {
  return (
    <div className="bg-gradient-to-r from-purple-500 to-blue-500 text-[11px] outline-none">
      <h2 className="bg-clip-text">Supercharge your workflow</h2>
      <p>Lorem ipsum dolor sit amet.</p>
      <img
        src="/team.png"
        className="rounded"
      />
      <span style={{ color: "#ff00aa" }}>New</span>
    </div>
  );
}
