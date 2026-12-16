"""Generate 5° vector cells from Natural Earth 10m shapefile ZIPs.
Requires pyshp, shapely 2 and numpy. Run from repository root with ZIP directory.
"""
import json,sys,struct,math
from pathlib import Path
from collections import defaultdict
import shapefile,shapely
import numpy as np

cells=defaultdict(bytearray)
layers=['land','urban_areas','lakes','rivers_lake_centerlines','railroads','roads']
def parts(g):
    if g.is_empty:
        return
    if hasattr(g,'geoms'):
        for child in g.geoms:
            yield from parts(child)
    elif g.geom_type in ('Polygon','LineString'):
        yield g

for kind,name in enumerate(layers):
    print(name,flush=True)
    data=shapefile.Reader(str(Path(sys.argv[1])/(name+'.zip')),encodingErrors='replace')
    for s in data.iterShapes():
        if not s.points:continue
        from shapely.geometry import shape
        for g in parts(shape(s.__geo_interface__)):
            x0,y0,x1,y1=g.bounds
            if max(x1-x0,y1-y0)<.002:continue
            g=g.simplify(.00065,preserve_topology=False)
            for x in range(math.floor(x0/5),min(36,math.floor(x1/5)+1)):
                for y in range(math.floor(y0/5),min(18,math.floor(y1/5)+1)):
                    clipped=shapely.clip_by_rect(g,x*5,y*5,x*5+5,y*5+5)
                    for geom in parts(clipped):
                        rings=[geom.exterior,*geom.interiors] if kind<3 else [geom]
                        buf=cells[f'{x}_{y}']
                        buf.extend(struct.pack('<HH',kind,len(rings)))
                        for ring in rings:
                            coords=np.rint((np.asarray(ring.coords)[:,:2]-[x*5,y*5])*10000).astype('<u2')
                            buf.extend(struct.pack('<I',len(coords)))
                            buf.extend(coords.tobytes())
def pack(cells):
    with open('public/atlas.bin','wb') as out:
        for key,buf in sorted(cells.items()):
            x,y=map(int,key.split('_'))
            out.write(struct.pack('<hhI',x,y,len(buf)))
            out.write(buf)
pack(cells)
