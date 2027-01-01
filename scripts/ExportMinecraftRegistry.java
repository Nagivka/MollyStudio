// Offline build helper. No Minecraft classes or Java runtime are shipped with the app.
import java.lang.reflect.*;
import java.nio.file.*;
import java.util.*;
import com.google.gson.*;
import org.joml.*;

class ExportMinecraftRegistry {
    static final Gson JSON = new GsonBuilder().create();
    static Object field(Object object, String name) throws Exception {
        Field field = object.getClass().getDeclaredField(name);
        field.setAccessible(true);
        return field.get(object);
    }
    static float number(Object object, String name) throws Exception { return ((Number)field(object,name)).floatValue(); }
    static void visit(Object part, Matrix4f parent, List<Object> output, String path, List<Object> bones) throws Exception {
        if (!(boolean)field(part,"visible")) return;
        Matrix4f transform = new Matrix4f(parent)
            .translate(number(part,"x"),number(part,"y"),number(part,"z"))
            .rotateZYX(number(part,"zRot"),number(part,"yRot"),number(part,"xRot"))
            .scale(number(part,"xScale"),number(part,"yScale"),number(part,"zScale"));
        Vector3f pivot = transform.getTranslation(new Vector3f());
        bones.add(Map.of("path",path,"pivot",new float[]{pivot.x,-pivot.y,pivot.z}));
        if (!(boolean)field(part,"skipDraw")) for (Object cube : (List<?>)field(part,"cubes")) {
            for (Object polygon : (Object[])field(cube,"polygons")) {
                List<Object> vertices = new ArrayList<>();
                for (Object vertex : (Object[])field(polygon,"vertices")) {
                    Vector3f pos = transform.transformPosition(new Vector3f(number(vertex,"x"),number(vertex,"y"),number(vertex,"z")));
                    vertices.add(new float[]{pos.x,-pos.y,pos.z,number(vertex,"u"),number(vertex,"v")});
                }
                Vector3f normal = new Matrix3f(transform).invert().transpose().transform(new Vector3f((Vector3fc)field(polygon,"normal"))).normalize();
                if(normal.isFinite())output.add(Map.of("bone",path,"vertices",vertices,"normal",new float[]{normal.x,-normal.y,normal.z}));
            }
        }
        for (var child : ((Map<?,?>)field(part,"children")).entrySet()) visit(child.getValue(),transform,output,path+"/"+child.getKey(),bones);
    }
    public static void main(String[] args) throws Exception {
    for(Field f:net.minecraft.world.entity.EntityTypes.class.getFields()){
        if(f.getGenericType() instanceof ParameterizedType p && p.getActualTypeArguments()[0] instanceof Class<?> c && net.minecraft.world.entity.Mob.class.isAssignableFrom(c)) System.out.println("MOB "+f.getName().toLowerCase(Locale.ROOT));
    }
    Files.createDirectories(Path.of("mesh"));
    for(var e:net.minecraft.client.model.geom.LayerDefinitions.createRoots().entrySet()){
        String id=e.getKey().model().getPath().replace("/","_")+"-"+e.getKey().layer();
        List<Object> faces=new ArrayList<>(), bones=new ArrayList<>();
        visit(e.getValue().bakeRoot(),new Matrix4f(),faces,"",bones);
        Files.createDirectories(Path.of("bones"));
        Files.writeString(Path.of("bones",id+".json"),JSON.toJson(bones));
        Files.writeString(Path.of("mesh",id+".json"),new GsonBuilder().serializeSpecialFloatingPointValues().create().toJson(faces));
    }
    }
}
