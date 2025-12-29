
import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import { Molecule, Atom, Bond, EditTool, BondType } from '../types';

interface MoleculeCanvasProps {
  molecule: Molecule | null;
  activeTool: EditTool;
  onEditAtom?: (id: string, element: string) => void;
  onDeleteAtom?: (id: string) => void;
  onAddAtom?: (element: string, x: number, y: number) => void;
  onAddBond?: (sourceId: string, targetId: string, type: BondType) => void;
  onDeleteBond?: (sourceId: string, targetId: string) => void;
}

const MoleculeCanvas: React.FC<MoleculeCanvasProps> = ({ 
  molecule, 
  activeTool,
  onEditAtom, 
  onDeleteAtom, 
  onAddAtom,
  onAddBond,
  onDeleteBond
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selectedAtom, setSelectedAtom] = useState<string | null>(null);

  useEffect(() => {
    if (!svgRef.current || !molecule) return;

    const width = svgRef.current.clientWidth || 800;
    const height = svgRef.current.clientHeight || 600;
    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const defs = svg.append("defs");
    const filter = defs.append("filter")
        .attr("id", "glow")
        .attr("x", "-50%")
        .attr("y", "-50%")
        .attr("width", "200%")
        .attr("height", "200%");
    filter.append("feGaussianBlur").attr("stdDeviation", "2.5").attr("result", "blur");
    filter.append("feComposite").attr("in", "SourceGraphic").attr("in2", "blur").attr("operator", "over");

    const g = svg.append("g");

    const zoom = d3.zoom<SVGSVGElement, unknown>().on("zoom", (event) => {
      g.attr("transform", event.transform);
    });
    svg.call(zoom);

    // Click on background to add atom
    svg.on("click", (event) => {
      if (event.target.tagName === 'svg' && activeTool === 'ATOM') {
        const [x, y] = d3.pointer(event, g.node());
        const el = prompt("Element Symbol (e.g. C, H, O):", "C");
        if (el && onAddAtom) onAddAtom(el.toUpperCase(), x, y);
      }
    });

    const simulation = d3.forceSimulation<Atom>(molecule.atoms)
      .force("link", d3.forceLink<Atom, Bond>(molecule.bonds).id((d: any) => d.id).distance(100))
      .force("charge", d3.forceManyBody().strength(-400))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("collision", d3.forceCollide().radius(40));

    // Links
    const link = g.append("g")
      .selectAll("line")
      .data(molecule.bonds)
      .join("line")
      .attr("stroke", (d) => d.type === 'double' ? "#10b981" : d.type === 'triple' ? "#3b82f6" : "#4b5563")
      .attr("stroke-opacity", 0.8)
      .attr("stroke-width", (d) => (d.type === 'double' ? 6 : d.type === 'triple' ? 10 : 3))
      .attr("class", "cursor-pointer hover:stroke-red-500 transition-colors")
      .on("click", (event, d) => {
        if (activeTool === 'ERASE' && onDeleteBond) {
          onDeleteBond(typeof d.source === 'string' ? d.source : (d.source as any).id, 
                       typeof d.target === 'string' ? d.target : (d.target as any).id);
        }
      });

    // Nodes
    const node = g.append("g")
      .selectAll("g")
      .data(molecule.atoms)
      .join("g")
      .attr("class", "cursor-pointer")
      .call(d3.drag<SVGGElement, any>()
        .on("start", (event, d) => {
          if (!event.active) simulation.alphaTarget(0.3).restart();
          d.fx = d.x; d.fy = d.y;
        })
        .on("drag", (event, d) => {
          d.fx = event.x; d.fy = event.y;
        })
        .on("end", (event, d) => {
          if (!event.active) simulation.alphaTarget(0);
          d.fx = null; d.fy = null;
        }) as any);

    node.append("circle")
      .attr("r", 20)
      .attr("fill", (d) => getElementColor(d.element))
      .attr("stroke", (d) => selectedAtom === d.id ? "#fff" : "#1f2937")
      .attr("stroke-width", (d) => selectedAtom === d.id ? 4 : 2)
      .style("filter", "url(#glow)")
      .on("click", (event, d) => {
        event.stopPropagation();
        if (activeTool === 'ERASE' && onDeleteAtom) {
          onDeleteAtom(d.id);
        } else if (activeTool === 'BOND') {
          if (selectedAtom && selectedAtom !== d.id) {
            const type = prompt("Bond type (1, 2, 3):", "1");
            const bondType: BondType = type === '2' ? 'double' : type === '3' ? 'triple' : 'single';
            if (onAddBond) onAddBond(selectedAtom, d.id, bondType);
            setSelectedAtom(null);
          } else {
            setSelectedAtom(d.id);
          }
        } else if (activeTool === 'ATOM' || activeTool === 'SELECT') {
          const newEl = prompt("Change element:", d.element);
          if (newEl && onEditAtom) onEditAtom(d.id, newEl.toUpperCase());
        }
      });

    node.append("text")
      .text((d) => d.element)
      .attr("dy", "0.35em")
      .attr("text-anchor", "middle")
      .attr("fill", "#000")
      .attr("font-weight", "900")
      .attr("font-size", "14px")
      .style("pointer-events", "none")
      .attr("class", "mono");

    simulation.on("tick", () => {
      link
        .attr("x1", (d: any) => d.source.x)
        .attr("y1", (d: any) => d.source.y)
        .attr("x2", (d: any) => d.target.x)
        .attr("y2", (d: any) => d.target.y);

      node.attr("transform", (d: any) => `translate(${d.x},${d.y})`);
    });

    return () => simulation.stop();
  }, [molecule, activeTool, selectedAtom]);

  const getElementColor = (el: string) => {
    switch (el.toUpperCase()) {
      case 'C': return '#4ade80'; 
      case 'O': return '#f87171'; 
      case 'H': return '#60a5fa'; 
      case 'N': return '#fbbf24'; 
      case 'S': return '#a78bfa'; 
      case 'CL': return '#84cc16';
      case 'F': return '#ec4899';
      default: return '#e2e8f0'; 
    }
  };

  if (!molecule) return (
    <div className="flex flex-col items-center justify-center h-full text-gray-700 bg-black/40 rounded-2xl border border-dashed border-gray-800">
      <p className="italic mono uppercase text-xs">Awaiting Molecular Data...</p>
    </div>
  );

  return (
    <div className="w-full h-full relative overflow-hidden bg-[#0a0f1d] rounded-3xl border-2 border-gray-800 shadow-2xl">
      <div className="absolute top-6 left-6 z-10 space-y-2 pointer-events-none">
        <div className="flex gap-2">
            <div className={`px-3 py-1 bg-emerald-500 text-black text-[10px] font-black tracking-widest uppercase rounded ${molecule.stability === 'highly-reactive' ? 'bg-orange-500' : ''}`}>
              {molecule.stability || 'EXPERIMENTAL'}
            </div>
            {molecule.warnings && molecule.warnings.length > 0 && (
              <div className="px-3 py-1 bg-red-600 text-white text-[10px] font-black tracking-widest uppercase rounded animate-pulse">
                WARNING: UNSTABLE
              </div>
            )}
        </div>
        <h3 className="text-3xl font-black text-white italic drop-shadow-md tracking-tighter">{molecule.name}</h3>
        <p className="text-sm text-gray-500 mono bg-black/50 px-2 py-1 rounded inline-block">{molecule.formula}</p>
      </div>

      <div className="absolute bottom-6 right-6 z-10 flex flex-col items-end gap-1 opacity-50 pointer-events-none">
        <span className="text-[10px] mono text-gray-500">SIMULATION_ACTIVE</span>
        <span className="text-[10px] mono text-gray-500">RENDER_MODE: PURE_SVG</span>
      </div>

      <svg 
        ref={svgRef} 
        className="w-full h-full"
      />
      
      {selectedAtom && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 translate-y-[200px] z-20 px-4 py-2 bg-blue-500 text-white rounded-full text-xs font-bold animate-bounce shadow-xl">
          SELECT ANOTHER ATOM TO CREATE BOND
        </div>
      )}
    </div>
  );
};

export default MoleculeCanvas;
