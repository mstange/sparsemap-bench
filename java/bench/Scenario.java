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
  private final int[] positions;
  private int seed = 12345;
  private int keystrokes;

  @SuppressWarnings("unchecked")
  Scenario(int entries, int mapCount, int doc, double at, int gets, int inserts) {
    this.doc = doc;
    this.at = at;
    this.gets = gets;
    this.inserts = inserts;
    positions = null;
    maps = new SparseMap[mapCount];
    int step = Math.max(1, doc / entries);
    for (int m = 0; m < mapCount; m++) {
      maps[m] = new SparseMap<>();
      for (int j = 0; j < entries; j++) {
        maps[m].set(j * step + random(step), new Object());
      }
    }
  }

  /**
   * One map per entry of sizes, with that many keys spread evenly over a document of length doc.
   * Each keystroke inserts a character after the first prefix keys of every map.
   */
  @SuppressWarnings("unchecked")
  Scenario(JsIntArray sizes, int doc, int prefix) {
    this.doc = doc;
    this.at = 0;
    this.gets = 0;
    this.inserts = 0;
    maps = new SparseMap[sizes.length];
    positions = new int[sizes.length];
    for (int m = 0; m < sizes.length; m++) {
      int n = sizes.get(m);
      maps[m] = new SparseMap<>();
      for (int j = 0; j < n; j++) {
        maps[m].set((int) ((double) j * doc / n), new Object());
      }
      positions[m] = (int) ((double) prefix * doc / n);
    }
  }

  int keystroke() {
    if (positions != null) {
      for (int m = 0; m < maps.length; m++) {
        maps[m].shift(positions[m], 1);
      }
      keystrokes++;
      return maps.length;
    }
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
