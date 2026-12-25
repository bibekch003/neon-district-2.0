using UnrealBuildTool;

public class RoadKingEditorTarget : TargetRules
{
    public RoadKingEditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.V5;
        IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_5;
        ExtraModuleNames.Add("RoadKing");
    }
}
