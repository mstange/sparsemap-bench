package bench;

import sparsemap.SparseMap;
import sparsemap.js.JsIntArray;

/** Synthetic keystrokes; see Bench.newScenario. */
final class Scenario {
  private final SparseMap<Object>[] maps;
  private final int doc;
  private final double at;
  private final int gets;
  private final int inserts;
  private int seed = 12345;
  private int keystrokes;

  @SuppressWarnings("unchecked")
  Scenario(int entries, int mapCount, int doc, double at, int gets, int inserts) {
    this.doc = doc;
    this.at = at;
    this.gets = gets;
    this.inserts = inserts;
    maps = new SparseMap[mapCount];
    int step = Math.max(1, doc / entries);
    for (int m = 0; m < mapCount; m++) {
      maps[m] = new SparseMap<>();
      for (int j = 0; j < entries; j++) {
        maps[m].set(j * step + random(step), new Object());
      }
    }
  }

  int keystroke() {
    int position = (int) (doc * at) + keystrokes % 7;
    for (SparseMap<Object> map : maps) {
      map.shift(position, 1);
    }
    int sink = 0;
    for (int g = 0; g < gets; g++) {
      SparseMap<Object> map = maps[random(maps.length)];
      JsIntArray keys = map.getKeys();
      if (keys.length > 0 && map.get(keys.get(random(keys.length))) != null) {
        sink++;
      }
    }
    for (int i = 0; i < inserts; i++) {
      maps[random(maps.length)].set(random(doc), new Object());
    }
    keystrokes++;
    return sink;
  }

  private int random(int bound) {
    seed = seed * 1103515245 + 12345;
    return (seed >>> 1) % bound;
  }
}
