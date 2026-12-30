package android.util;

public final class Base64 {
    private Base64() {}
    public static byte[] decode(byte[] input, int flags) { return java.util.Base64.getDecoder().decode(input); }
    public static byte[] decode(String input, int flags) { return java.util.Base64.getDecoder().decode(input); }
}
