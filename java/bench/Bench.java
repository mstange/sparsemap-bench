package bench;

import jsinterop.annotations.JsMethod;
import sparsemap.SparseMap;
import sparsemap.js.JsArray;
import sparsemap.js.JsIntArray;

/**
 * Drives SparseMap from the page (web/bench.js): replays the operations recorded in Docs, and
 * synthetic keystrokes. Every bundle compiles this class with one SparseMap implementation.
 */
public final class Bench {
  // Operation codes, in web/bench.js's OPS order.
  private static final int GET = 0;
  private static final int GET_KEYS = 1;
  private static final int GET_NEAREST_VALUE = 2;
  private static final int GET_FLOOR_VALUE = 3;
  private static final int SHIFT = 4;
  private static final int SPLICE = 5;
  private static final int SET = 6;
  private static final int INDEX_OF = 7;
  private static final int REMOVE = 8;
  private static final int CONTAINS_KEY = 9;
  private static final int GET_NEAREST_KEY = 10;
  private static final int IS_EMPTY = 11;
  private static final int CLEAR = 12;
  private static final int SIZE = 13;
  private static final int REMOVE_RANGE = 14;
  private static final int EQUALS = 15;
  private static final int SET_ALL = 16;
  private static final int SLICE = 17;

  /**
   * Builds the maps as they were when recording started: entry i puts value[i] at key[i] in map
   * mapIndex[i]. Returns an opaque handle for run and validate.
   */
  @JsMethod
  @SuppressWarnings("unchecked")
  public static Object prepare(
      int mapCount, JsIntArray mapIndex, JsIntArray key, JsArray<Object> value) {
    SparseMap<Object>[] maps = new SparseMap[mapCount];
    for (int i = 0; i < mapCount; i++) {
      maps[i] = new SparseMap<>();
    }
    for (int i = 0; i < mapIndex.length; i++) {
      maps[mapIndex.get(i)].set(key.get(i), value.get(i));
    }
    return maps;
  }

  /**
   * Replays operation i as code[i] on map[i], with the integer arguments a[i] and b[i], the value
   * value[i], and the other map other[i] (for EQUALS). Returns a checksum of the results.
   */
  @JsMethod
  @SuppressWarnings("unchecked")
  public static int run(
      Object handle,
      JsIntArray code,
      JsIntArray map,
      JsIntArray a,
      JsIntArray b,
      JsArray<Object> value,
      JsIntArray other) {
    SparseMap<Object>[] maps = (SparseMap<Object>[]) handle;
    int sink = 0;
    for (int i = 0; i < code.length; i++) {
      SparseMap<Object> m = maps[map.get(i)];
      switch (code.get(i)) {
        case GET:
          sink += m.get(a.get(i)) != null ? 1 : 0;
          break;
        case GET_KEYS:
          sink += m.getKeys().length;
          break;
        case GET_NEAREST_VALUE:
          sink += m.getNearestValue(a.get(i), b.get(i) != 0) != null ? 1 : 0;
          break;
        case GET_FLOOR_VALUE:
          sink += m.getFloorValue(a.get(i)) != null ? 1 : 0;
          break;
        case SHIFT:
          m.shift(a.get(i), b.get(i));
          break;
        case SPLICE:
          m.splice(a.get(i), b.get(i));
          break;
        case SET:
          m.set(a.get(i), value.get(i));
          break;
        case INDEX_OF:
          sink += m.indexOf(a.get(i), b.get(i) != 0);
          break;
        case REMOVE:
          m.remove(a.get(i));
          break;
        case CONTAINS_KEY:
          sink += m.containsKey(a.get(i)) ? 1 : 0;
          break;
        case GET_NEAREST_KEY:
          sink += m.getNearestKey(a.get(i), b.get(i) != 0);
          break;
        case IS_EMPTY:
          sink += m.isEmpty() ? 1 : 0;
          break;
        case CLEAR:
          m.clear();
          break;
        case SIZE:
          sink += m.size();
          break;
        case REMOVE_RANGE:
          m.removeRange(a.get(i), b.get(i));
          break;
        case EQUALS:
          sink += SparseMap.equals(m, maps[other.get(i)], null) ? 1 : 0;
          break;
        case SET_ALL:
          SparseMap.setAll((SparseMap<Boolean>) (SparseMap<?>) m, (JsIntArray) value.get(i));
          break;
        case SLICE:
          JsArray<Object> slice = m.slice(a.get(i), b.get(i));
          for (int j = 0; j < slice.length; j++) {
            sink += slice.has(j) ? 1 : 0;
          }
          break;
        default:
          throw new IllegalArgumentException("operation " + code.get(i));
      }
    }
    return sink;
  }

  /**
   * The number of maps whose keys or values differ from the expected final state: map i has
   * count[i] entries, listed in order in key and value.
   */
  @JsMethod
  @SuppressWarnings("unchecked")
  public static int validate(
      Object handle, JsIntArray count, JsIntArray key, JsArray<Object> value) {
    SparseMap<Object>[] maps = (SparseMap<Object>[]) handle;
    int mismatched = 0;
    int entry = 0;
    for (int i = 0; i < maps.length; i++) {
      JsIntArray keys = maps[i].getKeys();
      boolean same = keys.length == count.get(i);
      for (int j = 0; j < count.get(i); j++, entry++) {
        if (same && (keys.get(j) != key.get(entry) || !same(maps[i].get(key.get(entry)), value.get(entry)))) {
          same = false;
        }
      }
      if (!same) {
        mismatched++;
      }
    }
    return mismatched;
  }

  private static boolean same(Object actual, Object expected) {
    return expected == null ? actual == null : actual == expected;
  }

  /**
   * Synthetic keystrokes shaped like Docs': mapCount maps of entries keys spread over a document of
   * length doc. Each keystroke shifts every map at the fraction at of the document, then looks up
   * gets existing keys and sets inserts new ones.
   */
  @JsMethod
  public static Object newScenario(
      int entries, int mapCount, int doc, double at, int gets, int inserts) {
    return new Scenario(entries, mapCount, doc, at, gets, inserts);
  }

  /**
   * The Docs workload's rebuilds: one map per entry of sizes, keys spread over a document of length
   * doc, and each keystroke inserting a character after the first prefix keys of every map. Before
   * 60% of the keys Docs' class rebuilds each values array, so the keys written move every time.
   */
  @JsMethod
  public static Object newRebuilds(JsIntArray sizes, int doc, int prefix) {
    return new Scenario(sizes, doc, prefix);
  }

  /** One keystroke of the scenario; returns a checksum. */
  @JsMethod
  public static int keystroke(Object scenario) {
    return ((Scenario) scenario).keystroke();
  }
}
