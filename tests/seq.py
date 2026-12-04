# build a steps JSON: seq.py name "setup js" "move js" frames...   -> captures name_<frame>.jpg at the given frame numbers (30 fps)
import sys, json
name, setup, move = sys.argv[1:4]; frames = [int(x) for x in sys.argv[4:]]
st = [{"js": f"MG.G.flip=false; MGframe(0.1,45,false).then(()=>{{ {setup}; return MGframe(0.1,12,false); }})"}, {"js": move}]
prev = 0
for f in frames: st += [{"js": f"MGframe(1/30,{f-prev})"}, {"canvas": f"{name}_{f}"}]; prev = f
print(json.dumps(st))
