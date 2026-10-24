"""Regenerate the approved diagram from its SVG data; preserve all unrelated blocks."""
import xml.etree.ElementTree as ET
from pathlib import Path
import sys
ET.register_namespace('', 'http://www.w3.org/2000/svg')
base=Path(__file__).resolve().parents[1]
root=ET.parse(base/'docs/roadmap/roadmap-before-block-a-20261021.svg').getroot()
texts=[node for node in root.iter() if node.tag.endswith('text')]
start=next(i for i,node in enumerate(texts) if node.text=='Soporte, archivos y operación interna')
labels=[
 ('PRODUCCIÓN · acceso privado; restauración por validar','#17714d'),
 ('PRODUCCIÓN · F5; flujo con sesión real por validar','#17714d'),
 ('PARCIAL · baja inmediata; fecha/renovación pendientes','#a36517'),
 ('PARCIAL · reasignación; reserva voluntaria pendiente','#a36517'),
 ('PARCIAL · XLSX; staging y cola diferida pendientes','#a36517'),
 ('PRODUCCIÓN · monitor; fuentes externas pendientes','#17714d'),
]
texts[start+1].text='Código publicado · QA y ampliaciones pendientes'
texts[start+1].set('font-size','14')
for i,(label,color) in enumerate(labels):
 node=texts[start+3+i*2];node.text=label;node.set('fill',color)
# The picture's existing support status predates its already published F5 release.
for i,node in enumerate(texts):
 if node.text=='Soporte y tickets':
  texts[i+1].text='Tickets por módulo y captura privada';texts[i+2].text='F5 publicado; E2E autenticado por validar.'
  texts[i+3].text='PRODUCCIÓN';texts[i+3].set('fill','#17714d')
 if node.text=='Ordenado de menor a mayor complejidad · código previo · entornos y bloqueos diferenciados':
  node.text='21 oct 2026 · Bloque A actualizado; otros bloques conservan el corte previo'
# Replace existing recommendation band with concrete release evidence; preserve dimensions and hierarchy.
for node in texts:
 if node.text and node.text.startswith('Importante: Preview READY'):
  node.text='Bloque A · PR #155 · '+(sys.argv[1] if len(sys.argv)>1 else 'despliegue por verificar')+' · pendientes explícitos, sin porcentajes inventados.'
  node.set('font-size','16')
out=base/'docs/roadmap/roadmap-block-a-20261021.svg'
ET.ElementTree(root).write(out,encoding='unicode',xml_declaration=False)
print(out)
