/* Works out where the dots go, away from the page, so the page never freezes.
   The page sends the dots, lines and forces; this sends back positions as they settle. */
let current = 0;

onmessage = ({ data }) => {
  if (!self.d3) importScripts(...data.libs);
  const job = data.job, count = data.x.length; current = job;
  const nodes = Array.from({ length: count }, (_, i) => ({ x: data.x[i], y: data.y[i], z: data.z[i], r: data.r[i], push: data.push[i], pullX: data.pullX[i], pullY: data.pullY[i] }));
  const links = Array.from({ length: data.from.length }, (_, i) => ({ source: data.from[i], target: data.to[i], length: data.length[i], pull: data.pull[i] }));
  const simulation = d3.forceSimulation(nodes, 3).stop()
    .force("link", d3.forceLink(links).distance(link => link.length).strength(link => link.pull))
    .force("push", d3.forceManyBody().strength(node => node.push).theta(0.8).distanceMax(1100))
    .force("space", d3.forceCollide(node => node.r + 1.2).iterations(1))
    .force("x", d3.forceX().strength(node => node.pullX)).force("y", d3.forceY().strength(node => node.pullY)).force("z", d3.forceZ().strength(node => node.pullX))
    .alpha(data.alpha).alphaDecay(0.03);

  (function work() {
    if (job !== current) return;
    const until = performance.now() + 40;
    do simulation.tick(); while (performance.now() < until && simulation.alpha() > 0.001);
    const done = simulation.alpha() <= 0.001, spots = new Float32Array(count * 3);
    nodes.forEach((node, i) => { spots[i * 3] = node.x; spots[i * 3 + 1] = node.y; spots[i * 3 + 2] = node.z; });
    postMessage({ job, spots, done }, [spots.buffer]);
    if (!done) setTimeout(work); // lets a newer request in
  })();
};
