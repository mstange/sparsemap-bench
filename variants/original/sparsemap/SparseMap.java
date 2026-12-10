package sparsemap;

import java.util.function.BiPredicate;
import java.util.function.Function;
import jsinterop.annotations.JsIgnore;
import jsinterop.annotations.JsType;
import sparsemap.js.JsArray;
import sparsemap.js.JsArrays;
import sparsemap.js.JsIntArray;

/**
 * Values by document position: the keys, sorted, and a JS array of values indexed by key, which is
 * mostly holes. Moving the keys after an edit moves each value to its new index.
 *
 * <p>Docs' class as it is in kix_core (2026-11-27), written back in Java from the compiled code. The
 * names are guesses; the bracketed names are the minified ones. It is a JsType: its methods keep
 * their names (get, set, shift...) in the compiled code and stay on the prototype, as in Docs, while
 * Closure turns the @JsIgnore ones into plain functions.
 */
@JsType
public final class SparseMap<V> {
  /** values[key]. Docs' callers outside the class read it too ("key in map.values"). (F) */
  JsArray<V> values = new JsArray<>();

  /** (D) */
  JsIntArray keys = new JsIntArray();

  public V get(int key) {
    return values.get(key);
  }

  public void set(int key, V value) {
    JsArrays.put(values, key, value);
    JsArrays.insertSorted(keys, key);
  }

  public void remove(int key) {
    int index = JsArrays.binarySearch(keys, key);
    if (index >= 0) {
      JsArrays.delete(values, key);
      keys.splice(index, 1);
    }
  }

  /** (Fd) */
  public JsIntArray getKeys() {
    return keys;
  }

  /** (lb) */
  public boolean isEmpty() {
    return size() == 0;
  }

  public int size() {
    return keys.length;
  }

  /** The values of the keys in [start, end), indexed from start. */
  public JsArray<V> slice(int start, int end) {
    return values.slice(start, end);
  }

  /** Moves the keys at or after position by delta. */
  public void shift(int position, int delta) {
    if (delta == 0 || keys.length == 0) {
      return;
    }
    if (delta < 0) {
      int first = JsArrays.binarySearch(keys, position);
      if (first < 0) {
        first = -first - 1;
      }
      if (first >= keys.length) {
        return;
      }
      // The moved keys can land on or between the earlier keys from target on: merge them.
      int target = JsArrays.binarySearch(keys, keys.get(first) + delta);
      if (target < 0) {
        target = -target - 1;
      }
      JsIntArray staying = keys.slice(target, first);
      JsIntArray moving = keys.slice(first, keys.length);
      JsArray<V> moved = new JsArray<>();
      for (int i = 0; i < first; i++) {
        int key = keys.get(i);
        JsArrays.put(moved, key, values.get(key));
      }
      for (int i = first; i < keys.length; i++) {
        int key = keys.get(i);
        JsArrays.put(moved, key + delta, values.get(key));
      }
      values = moved;
      int s = 0;
      int m = 0;
      int out = target;
      while (m < moving.length) {
        int key = moving.get(m) + delta;
        if (s >= staying.length || key < staying.get(s)) {
          keys.set(out, key);
          m++;
        } else {
          if (key == staying.get(s)) {
            keys.set(out, key);
            m++;
          } else {
            keys.set(out, staying.get(s));
          }
          s++;
        }
        out++;
      }
      while (s < staying.length) {
        keys.set(out, staying.get(s));
        s++;
        out++;
      }
      if (out < keys.length) {
        keys.splice(out, keys.length - out);
      }
    } else if (keys.length != 1 && position > keys.get(Math.round(keys.length * 0.6f))) {
      // Past the key at 60%: move the tail in place, last key first.
      for (int i = keys.length - 1; i >= 0; i--) {
        int key = keys.get(i);
        if (key < position) {
          break;
        }
        JsArrays.put(values, key + delta, values.get(key));
        JsArrays.delete(values, key);
        keys.set(i, key + delta);
      }
    } else {
      // Otherwise build a new values array.
      JsArray<V> moved = new JsArray<>();
      for (int i = 0; i < keys.length; i++) {
        int key = keys.get(i);
        if (key >= position) {
          keys.set(i, key + delta);
          JsArrays.put(moved, key + delta, values.get(key));
        } else {
          JsArrays.put(moved, key, values.get(key));
        }
      }
      values = moved;
    }
  }

  public void clear() {
    values = new JsArray<>();
    keys = new JsIntArray();
  }

  /** [start, start + length) was deleted: drops its keys and moves the later ones back. */
  public void splice(int start, int length) {
    if (keys.length == 0 || start > keys.get(keys.length - 1)) {
      return;
    }
    int from = JsArrays.binarySearch(keys, start);
    from = from < 0 ? -from - 1 : from;
    int to = JsArrays.binarySearch(keys, start + length);
    to = to < 0 ? -to - 1 : to;
    int removed = to - from;
    JsArray<V> newValues = new JsArray<>();
    JsIntArray newKeys = new JsIntArray();
    for (int i = 0; i < from; i++) {
      int key = keys.get(i);
      JsArrays.put(newValues, key, values.get(key));
      newKeys.set(i, key);
    }
    for (int i = to; i < keys.length; i++) {
      int key = keys.get(i);
      JsArrays.put(newValues, key - length, values.get(key));
      newKeys.set(i - removed, key - length);
    }
    values = newValues;
    keys = newKeys;
  }

  public SparseMap<V> clone(Function<V, V> copy) {
    SparseMap<V> clone = new SparseMap<>();
    JsArray<V> newValues = new JsArray<>();
    for (int i = 0; i < keys.length; i++) {
      int key = keys.get(i);
      JsArrays.put(newValues, key, copy != null ? copy.apply(values.get(key)) : values.get(key));
    }
    clone.values = newValues;
    clone.keys = keys.slice(0);
    return clone;
  }

  public <W> SparseMap<W> map(Function<V, W> function) {
    SparseMap<W> mapped = new SparseMap<>();
    JsArray<W> newValues = new JsArray<>();
    for (int i = 0; i < keys.length; i++) {
      int key = keys.get(i);
      JsArrays.put(newValues, key, function.apply(values.get(key)));
    }
    mapped.values = newValues;
    mapped.keys = keys.slice(0);
    return mapped;
  }

  @Override
  @SuppressWarnings("unchecked")
  public boolean equals(Object other) {
    return other instanceof SparseMap && equals(this, (SparseMap<V>) other, null);
  }

  /** key in values, as Docs' callers test it. */
  @JsIgnore
  public boolean containsKey(int key) {
    return values.has(key);
  }

  /** The index of key, or if absent of the next key (ceiling) or the previous one. (tsc, ssc) */
  @JsIgnore
  public int indexOf(int key, boolean ceiling) {
    int index = JsArrays.binarySearch(keys, key);
    if (index < 0) {
      index = -index - (ceiling ? 1 : 2);
    }
    return index;
  }

  /** key if it has a value, else the next key (ceiling) or the previous one, or -1. (xsc) */
  @JsIgnore
  public int getNearestKey(int key, boolean ceiling) {
    if (get(key) != null) {
      return key;
    }
    int index = indexOf(key, ceiling);
    JsIntArray keys = getKeys();
    return index >= 0 && index < keys.length ? keys.get(index) : -1;
  }

  /** (wsc) */
  @JsIgnore
  public V getNearestValue(int key, boolean ceiling) {
    int nearest = getNearestKey(key, ceiling);
    return nearest > -1 ? values.get(nearest) : null;
  }

  /** The value at key or the last one before it. (NA) */
  @JsIgnore
  public V getFloorValue(int key) {
    return getNearestValue(key, false);
  }

  /** Drops the keys in [start, end]. (vsc) */
  @JsIgnore
  public void removeRange(int start, int end) {
    int from = indexOf(start, true);
    int to = from;
    for (; to < keys.length; to++) {
      int key = keys.get(to);
      if (key > end) {
        break;
      }
      JsArrays.delete(values, key);
    }
    keys.splice(from, to - from);
  }

  /** (ysc) */
  @JsIgnore
  public static <V> boolean equals(SparseMap<V> a, SparseMap<V> b, BiPredicate<V, V> equality) {
    if (a == b) {
      return true;
    }
    if (a == null || b == null || !sameKeys(a.keys, b.keys)) {
      return false;
    }
    if (equality == null) {
      equality = (x, y) -> x == y;
    }
    for (int i = 0; i < a.keys.length; i++) {
      int key = a.keys.get(i);
      if (!equality.test(a.values.get(key), b.values.get(key))) {
        return false;
      }
    }
    return true;
  }

  /** (usc) */
  @JsIgnore
  public static void setAll(SparseMap<Boolean> map, JsIntArray keys) {
    for (int i = 0; i < keys.length; i++) {
      map.set(keys.get(i), true);
    }
  }

  private static boolean sameKeys(JsIntArray a, JsIntArray b) {
    if (a.length != b.length) {
      return false;
    }
    for (int i = 0; i < a.length; i++) {
      if (a.get(i) != b.get(i)) {
        return false;
      }
    }
    return true;
  }
}
