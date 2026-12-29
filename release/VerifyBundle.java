import java.io.OutputStream;
import java.util.HexFormat;
import java.util.jar.JarFile;
import java.security.MessageDigest;

class VerifyBundle {
    public static void main(String[] args) throws Exception {
        var digest = MessageDigest.getInstance("SHA-256");
        try (var jar = new JarFile(args[0], true)) {
            var files = jar.entries();
            while (files.hasMoreElements()) {
                var file = files.nextElement();
                if (file.isDirectory() || file.getName().matches("(?i)META-INF/(?:MANIFEST.MF|[^/]+\\.(SF|RSA|EC|DSA))")) continue;
                try (var in = jar.getInputStream(file)) { in.transferTo(OutputStream.nullOutputStream()); }
                var certs = file.getCertificates();
                if (certs == null || !HexFormat.of().formatHex(digest.digest(certs[0].getEncoded()))
                    .equals("e42206bdf025c4f7b6b98c170f50e87b12168d81f1a097b55285065aefc09d5f"))
                    throw new SecurityException("Unexpected signer for " + file.getName());
            }
        }
    }
}
