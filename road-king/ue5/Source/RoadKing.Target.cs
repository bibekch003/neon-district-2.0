using UnrealBuildTool;

public class RoadKingTarget : TargetRules
{
    public RoadKingTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.V5;
        IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_5;
        ExtraModuleNames.Add("RoadKing");
    }
}
