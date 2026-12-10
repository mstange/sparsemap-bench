package sparsemap;

import java.util.function.BiPredicate;
import java.util.function.Function;
import jsinterop.annotations.JsIgnore;
import jsinterop.annotations.JsType;
import sparsemap.js.JsArray;
import sparsemap.js.JsArrays;
import sparsemap.js.JsIntArray;

/**
 * Values by document position: the keys, sorted, and the values in the same order, so values[i]
 * belongs to keys[i]. Both arrays are dense. Moving the keys after an edit only adds to keys; the
 * values stay where they are. A lookup is a binary search.
 *
 * <p>Docs' class (see ../original) rewritten around that layout, with the same methods.
 */
@JsType
public final class SparseMap<V> {
  /** values[i] is the value of keys[i]. */
  JsArray<V> values = new JsArray<>();

  JsIntArray keys = new JsIntArray();

  public V get(int key) {
    int index = JsArrays.binarySearch(keys, key);
    return index >= 0 ? values.get(index) : null;
  }

  public void set(int key, V value) {
    int size = keys.length;
    if (size == 0 || key > keys.get(size - 1)) {
      keys.push(key);
      JsArrays.put(values, size, value);
      return;
    }
    int index = JsArrays.binarySearch(keys, key);
    if (index >= 0) {
      JsArrays.put(values, index, value);
    } else {
      index = -index - 1;
      keys.splice(index, 0, key);
      values.splice(index, 0, value != null ? value : null);
    }
  }

  public void remove(int key) {
    int index = JsArrays.binarySearch(keys, key);
    if (index >= 0) {
      keys.splice(index, 1);
      values.splice(index, 1);
    }
  }

  public JsIntArray getKeys() {
    return keys;
  }

  public boolean isEmpty() {
    return size() == 0;
  }

  public int size() {
    return keys.length;
  }

  /** The values of the keys in [start, end), indexed from start. */
  public JsArray<V> slice(int start, int end) {
    JsArray<V> slice = new JsArray<>();
    for (int i = indexOf(start, true); i < keys.length && keys.get(i) < end; i++) {
      JsArrays.put(slice, keys.get(i) - start, values.get(i));
    }
    return slice;
  }

  /** Moves the keys at or after position by delta. */
  public void shift(int position, int delta) {
    if (delta == 0 || keys.length == 0) {
      return;
    }
    int first = indexOf(position, true);
    if (first >= keys.length) {
      return;
    }
    if (delta > 0) {
      for (int i = first; i < keys.length; i++) {
        keys.set(i, keys.get(i) + delta);
      }
      return;
    }
    // The moved keys can land on or between the earlier keys from target on: merge them. A moved
    // key that lands on an earlier one replaces it, as in the original.
    int target = indexOf(keys.get(first) + delta, true);
    JsIntArray newKeys = keys.slice(0, target);
    JsArray<V> newValues = values.slice(0, target);
    int s = target;
    int m = first;
    while (s < first || m < keys.length) {
      int staying = s < first ? keys.get(s) : Integer.MAX_VALUE;
      int moved = m < keys.length ? keys.get(m) + delta : Integer.MAX_VALUE;
      if (staying < moved) {
        newKeys.push(staying);
        newValues.push(values.get(s++));
      } else {
        newKeys.push(moved);
        newValues.push(values.get(m++));
        if (staying == moved) {
          s++;
        }
      }
    }
    keys = newKeys;
    values = newValues;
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
    int from = indexOf(start, true);
    int to = indexOf(start + length, true);
    keys.splice(from, to - from);
    values.splice(from, to - from);
    for (int i = from; i < keys.length; i++) {
      keys.set(i, keys.get(i) - length);
    }
  }

  public SparseMap<V> clone(Function<V, V> copy) {
    SparseMap<V> clone = new SparseMap<>();
    JsArray<V> newValues = new JsArray<>();
    for (int i = 0; i < keys.length; i++) {
      JsArrays.put(newValues, i, copy != null ? copy.apply(values.get(i)) : values.get(i));
    }
    clone.values = newValues;
    clone.keys = keys.slice(0);
    return clone;
  }

  public <W> SparseMap<W> map(Function<V, W> function) {
    SparseMap<W> mapped = new SparseMap<>();
    JsArray<W> newValues = new JsArray<>();
    for (int i = 0; i < keys.length; i++) {
      JsArrays.put(newValues, i, function.apply(values.get(i)));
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

  @JsIgnore
  public boolean containsKey(int key) {
    return JsArrays.binarySearch(keys, key) >= 0;
  }

  /** The index of key, or if absent of the next key (ceiling) or the previous one. */
  @JsIgnore
  public int indexOf(int key, boolean ceiling) {
    int index = JsArrays.binarySearch(keys, key);
    if (index < 0) {
      index = -index - (ceiling ? 1 : 2);
    }
    return index;
  }

  /** key if present, else the next key (ceiling) or the previous one, or -1. */
  @JsIgnore
  public int getNearestKey(int key, boolean ceiling) {
    int index = indexOf(key, ceiling);
    return index >= 0 && index < keys.length ? keys.get(index) : -1;
  }

  @JsIgnore
  public V getNearestValue(int key, boolean ceiling) {
    int index = indexOf(key, ceiling);
    return index >= 0 && index < keys.length ? values.get(index) : null;
  }

  /** The value at key or the last one before it. */
  @JsIgnore
  public V getFloorValue(int key) {
    return getNearestValue(key, false);
  }

  /** Drops the keys in [start, end]. */
  @JsIgnore
  public void removeRange(int start, int end) {
    int from = indexOf(start, true);
    int to = from;
    while (to < keys.length && keys.get(to) <= end) {
      to++;
    }
    keys.splice(from, to - from);
    values.splice(from, to - from);
  }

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
      if (!equality.test(a.values.get(i), b.values.get(i))) {
        return false;
      }
    }
    return true;
  }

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
